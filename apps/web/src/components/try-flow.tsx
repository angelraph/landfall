"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { openBusiness, signInWithPasskey, type Business, type Protection } from "@/lib/business";
import { NETWORKS } from "@/lib/config";
import { createInvoice, invoiceLink, privateWords, rememberWords, type Words } from "@/lib/invoice-link";
import { passkeysWork } from "@/lib/passkey";
import { settle, tryPay, type Progress, type TryPayment } from "@/lib/progress";
import { usdc } from "@/lib/stellar";
import { signAndSend, toStroops } from "@/lib/wallet";
import { ArrowRight, Check } from "./ui";

const net = NETWORKS.testnet;
/** The demo customer pays invoices up to this much (see api/try-pay). */
const MAX = 10_000_000n;
const KEY = "landfall.try";

type Run = {
  business: Business;
  openTx?: string;
  what: string;
  words?: Words;
  amount: string;
  id?: number;
  invoiceTx?: string;
  payment?: TryPayment;
  paidTx?: string;
  refundTx?: string;
};

const stellarTx = (h: string) => `${net.explorer}/tx/${h}`;

function Proof({ href, children = "See the transaction" }: { href: string; children?: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="text-[13px] font-medium text-navy-700 hover:underline">
      {children} ↗
    </a>
  );
}

type State = "wait" | "now" | "done";
function Step({ state, title, children, last = false }: { state: State; title: string; children?: ReactNode; last?: boolean }) {
  return (
    <li className="relative flex gap-4 pb-6 last:pb-0" aria-current={state === "now" ? "step" : undefined}>
      {last ? null : <span className={`absolute bottom-0 left-[13px] top-8 w-px ${state === "done" ? "bg-teal/50" : "bg-line"}`} />}
      {state === "done" ? (
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-teal text-navy-900">
          <Check className="h-3.5 w-3.5" />
        </span>
      ) : state === "now" ? (
        <span className="h-7 w-7 shrink-0 animate-spin rounded-full border-2 border-line border-t-teal motion-reduce:animate-none" />
      ) : (
        <span className="h-7 w-7 shrink-0 rounded-full border-2 border-line bg-white" />
      )}
      <div className="min-w-0 flex-1 pt-0.5">
        <p className={`text-[15px] font-medium ${state === "wait" ? "text-slate-light" : "text-ink"}`}>{title}</p>
        {children ? <div className="mt-1 text-[13.5px] leading-relaxed text-slate">{children}</div> : null}
      </div>
    </li>
  );
}

const field = "mt-2 h-12 w-full rounded-full border border-line bg-mist px-5 text-[16px] text-ink outline-none focus:border-navy-700";
const primary =
  "inline-flex h-12 items-center justify-center gap-2 rounded-full bg-teal px-6 text-[15px] font-semibold text-navy-900 transition-colors hover:bg-[#3fe3c3] disabled:opacity-60";

export function TryFlow() {
  const [name, setName] = useState("");
  const [what, setWhat] = useState("");
  const [amount, setAmount] = useState("0.25");
  const [protection, setProtection] = useState<Protection>("test-key");
  const [canPasskey, setCanPasskey] = useState(false);
  const [run, setRun] = useState<Run | null>(null);
  /** What this browser is doing right now. */
  const [busy, setBusy] = useState<"account" | "contract" | "invoice" | "pay" | "refund" | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [slow, setSlow] = useState(false);
  const [copied, setCopied] = useState(false);
  const top = useRef<HTMLDivElement>(null);

  const save = (r: Run | null) => {
    setRun(r);
    try {
      if (r) localStorage.setItem(KEY, JSON.stringify(r));
      else localStorage.removeItem(KEY);
    } catch {
      /* storage blocked: the run lasts until the page is closed */
    }
  };

  useEffect(() => {
    setCanPasskey(passkeysWork());
    try {
      const r = JSON.parse(localStorage.getItem(KEY) ?? "null") as Run | null;
      if (r?.business?.account) setRun(r);
    } catch {
      /* nothing saved */
    }
  }, []);

  const attempt = async (work: () => Promise<void>) => {
    setError(null);
    try {
      await work();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const start = (e: FormEvent) => {
    e.preventDefault();
    void attempt(async () => {
      const value = toStroops(amount);
      if (value <= 0n || value > MAX) throw new Error("Choose an amount between 0.01 and 1.00 test dollars.");
      top.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      let r = run;
      if (!r) {
        const { business, hash } = await openBusiness(name.trim(), protection, setBusy);
        r = { business, openTx: hash, what: what.trim(), amount };
        save(r);
      }
      setBusy("invoice");
      const words = privateWords(r.business.name, what);
      const inv = await createInvoice(net, r.business.owner, r.business.account, value, 0, words);
      rememberWords(r.business.account, inv.id, words);
      save({ ...r, what: what.trim(), words, amount, id: inv.id, invoiceTx: inv.hash });
    });
  };

  const signIn = () =>
    attempt(async () => {
      const business = await signInWithPasskey();
      save({ business, what: "", amount: "0.25" });
    });

  const pay = () =>
    attempt(async () => {
      if (!run?.id) return;
      setBusy("pay");
      const payment = await tryPay({ account: run.business.account, id: run.id });
      save({ ...run, payment });
    });

  const refund = () =>
    attempt(async () => {
      if (!run?.id) return;
      setBusy("refund");
      const { hash } = await signAndSend(net, run.business.owner, run.business.account, "refund_cctp", (b) => [
        new b.Address(run.business.owner).toScVal(),
        b.nativeToScVal(run.id, { type: "u64" }),
        b.nativeToScVal(0n, { type: "i128" }),
      ]);
      save({ ...run, refundTx: hash });
    });

  // While money is moving, ask the hosted service to move it one step further and say where it is.
  const move = progress?.moves[0];
  const paid = progress?.status === "Paid" || progress?.status === "Overpaid";
  const back = progress?.refunds.find((r) => r.startTx === run?.refundTx) ?? progress?.refunds[0];
  const settled = paid && (!run?.refundTx || back?.stage === "returned");
  const account = run?.business.account;
  const id = run?.id;
  const from = run?.payment?.from;
  const refundTx = run?.refundTx;
  useEffect(() => {
    if (!account || !id || !from || settled) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const late = setTimeout(() => alive && setSlow(true), 75_000);
    const tick = async () => {
      try {
        const p = await settle({ network: "testnet", account, id, refundTo: from });
        if (!alive) return;
        setProgress(p);
        const tx = p.moves.find((m) => m.paidTx)?.paidTx;
        if (tx) setRun((r) => (r ? { ...r, paidTx: tx } : r));
      } catch {
        /* a network was busy; ask again */
      }
      if (alive) timer = setTimeout(tick, 2500);
    };
    void tick();
    return () => {
      alive = false;
      clearTimeout(timer);
      clearTimeout(late);
      setSlow(false);
    };
  }, [account, id, from, settled, refundTx]);

  const again = () => {
    // Keep the business; start a new invoice.
    if (!run) return;
    save({ business: run.business, openTx: run.openTx, what: "", amount: "0.25" });
    setProgress(null);
    setWhat("");
    setError(null);
  };

  const link = run?.id ? invoiceLink("/pay", net, run.business.account, run.id, run.words ?? { from: run.business.name, what: run.what }) : "";
  const surplus = progress ? BigInt(progress.surplus) : 0n;
  const problem = error ? (
    <p role="alert" className="mt-5 rounded-2xl bg-rose/10 px-4 py-3 text-[14px] text-[#a52c40]">
      {error}
    </p>
  ) : null;

  const opening = busy === "account" || busy === "contract" || busy === "invoice";

  // 1. The form
  if (!run?.id && !opening) {
    return (
      <div ref={top} className="grid scroll-mt-24 gap-6 lg:grid-cols-[1fr_360px]">
        <form onSubmit={start} className="rounded-3xl border border-line bg-white p-6 shadow-[0_30px_80px_-50px_rgba(10,31,68,0.4)] sm:p-9">
          <h2 className="text-[20px] font-semibold tracking-tight text-ink">
            {run ? `A new invoice from ${run.business.name}` : "Write your first invoice"}
          </h2>
          {run ? null : (
            <label className="mt-6 block text-[13.5px] font-medium text-ink">
              Your business name
              <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} placeholder="Ada Design Studio" className={field} />
            </label>
          )}
          <label className="mt-5 block text-[13.5px] font-medium text-ink">
            What is the invoice for?
            <input value={what} onChange={(e) => setWhat(e.target.value)} required maxLength={120} placeholder="Website design" className={field} />
          </label>
          <label className="mt-5 block text-[13.5px] font-medium text-ink">
            Amount, in test dollars
            <input
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))}
              required
              inputMode="decimal"
              aria-describedby="try-max"
              className={`${field} tabular-nums`}
            />
          </label>
          <p id="try-max" className="mt-2 text-[12.5px] text-slate">
            Up to 1.00, so there is enough test money for everyone.
          </p>
          {run || !canPasskey ? null : (
            <fieldset className="mt-6">
              <legend className="text-[13.5px] font-medium text-ink">Who can open this account?</legend>
              <div className="mt-2 grid gap-3 sm:grid-cols-2">
                {(
                  [
                    ["test-key", "Quick start", "Anyone using this browser. Nothing to set up."],
                    ["passkey", "Only you", "Uses your fingerprint, face or device PIN. Works on your other devices too."],
                  ] as const
                ).map(([k, t, d]) => (
                  <label
                    key={k}
                    className={`cursor-pointer rounded-2xl border p-4 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-navy-700 ${
                      protection === k ? "border-teal bg-teal/8 ring-1 ring-teal" : "border-line hover:bg-mist"
                    }`}
                  >
                    <input type="radio" name="protection" value={k} checked={protection === k} onChange={() => setProtection(k)} className="sr-only" />
                    <span className="block text-[14.5px] font-semibold text-ink">{t}</span>
                    <span className="mt-1 block text-[12.5px] leading-snug text-slate">{d}</span>
                  </label>
                ))}
              </div>
              {protection === "passkey" ? (
                <p className="mt-2 text-[12.5px] text-slate">Your device will ask three times: to create the passkey, open the account and approve the invoice.</p>
              ) : null}
            </fieldset>
          )}
          <button className={`${primary} mt-7 w-full sm:w-auto`}>
            Create my invoice <ArrowRight />
          </button>
          {run || !canPasskey ? null : (
            <button type="button" onClick={signIn} className="mt-4 block text-[13.5px] font-medium text-navy-700 hover:underline sm:ml-1">
              Already have an account? Use your fingerprint or face
            </button>
          )}
          {problem}
        </form>
        <aside className="h-fit rounded-3xl bg-mist p-6 sm:p-7">
          <h2 className="text-[15px] font-semibold text-ink">What will happen</h2>
          <ol className="mt-4 space-y-3.5 text-[14px] leading-relaxed text-slate">
            <li>1. You get your own business account. Only you can take money out of it.</li>
            <li>2. You get a payment link to share.</li>
            <li>3. A customer pays with digital dollars held on another network, called Base.</li>
            <li>4. The money arrives on Stellar and the invoice marks itself paid.</li>
            <li>5. The customer pays a little too much, and you send the extra back.</li>
          </ol>
          <p className="mt-5 text-[12.5px] leading-relaxed text-slate">
            The account is kept in this browser and only works on Stellar&apos;s test network. Digital dollars are USDC, a token
            designed to be worth one US dollar. Here they are test versions with no value.
          </p>
        </aside>
      </div>
    );
  }

  // 2. Everything after it
  const st = (done: boolean, now: boolean): State => (done ? "done" : now ? "now" : "wait");
  return (
    <div ref={top} className="grid scroll-mt-24 gap-6 lg:grid-cols-[1fr_400px] [&>*]:min-w-0">
      <section className="h-fit rounded-3xl border border-line bg-white p-6 shadow-[0_30px_80px_-50px_rgba(10,31,68,0.4)] sm:p-9">
        {!run?.id ? (
          <>
            <h2 className="text-[22px] font-semibold tracking-tight text-ink">Setting up {run?.business.name ?? (name || "your business")}</h2>
            <p className="mt-2 text-[14.5px] text-slate">This takes about 20 seconds. In a normal sign-up you would do it once.</p>
          </>
        ) : !run.payment ? (
          <>
            <h2 className="text-[22px] font-semibold tracking-tight text-ink">Your invoice is ready to share</h2>
            <p className="mt-2 text-[14.5px] leading-relaxed text-slate">
              You would send this link to your customer by email or chat. Today, our demo customer will pay it for you.
            </p>
            <div className="mt-5 flex items-center gap-3 rounded-2xl bg-mist p-4">
              <p className="min-w-0 flex-1 truncate font-mono text-[13px] text-ink">{`landfall-tau.vercel.app${link}`}</p>
              <button
                type="button"
                onClick={() =>
                  navigator.clipboard?.writeText(`${window.location.origin}${link}`).then(() => {
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1500);
                  })
                }
                className="h-9 shrink-0 rounded-full border border-line bg-white px-4 text-[13px] font-medium text-ink hover:bg-white/60"
              >
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <button type="button" onClick={pay} disabled={busy === "pay"} className={primary}>
                {busy === "pay" ? "The customer is paying…" : "Pay as a customer"}
              </button>
              <a
                href={link}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-12 items-center justify-center rounded-full border border-line px-6 text-[15px] font-medium text-ink hover:bg-mist"
              >
                See what they see
              </a>
            </div>
          </>
        ) : !paid ? (
          <>
            <h2 className="text-[22px] font-semibold tracking-tight text-ink">The money is on its way</h2>
            <p className="mt-2 text-[14.5px] leading-relaxed text-slate">
              The customer made one ordinary transfer and can close their phone. You don&apos;t need to do anything either.
            </p>
            {slow ? (
              <p className="mt-4 rounded-2xl bg-amber/12 px-4 py-3 text-[13.5px] text-[#7a4d0c]">
                The test networks are slower than usual. The payment is safe and will finish by itself, even if you close this page.
              </p>
            ) : null}
          </>
        ) : (
          <>
            <div className="flex items-center gap-3">
              <span className="grid h-11 w-11 place-items-center rounded-full bg-teal text-navy-900">
                <Check className="h-5 w-5" />
              </span>
              <h2 className="text-[26px] font-semibold tracking-tight text-ink">You got paid</h2>
            </div>
            <p className="mt-3 text-[14.5px] leading-relaxed text-slate">
              {run.amount} test dollars for “{run.what}” are in {run.business.name}&apos;s account. The payment found its own invoice:
              nobody typed a reference number.
            </p>
            {surplus > 0n ? (
              <div className="mt-6 rounded-2xl border border-cyan/40 bg-cyan/8 p-5">
                <p className="text-[15px] font-medium text-ink">The customer sent {usdc(surplus, 2)} too much</p>
                <p className="mt-1 text-[13.5px] leading-relaxed text-slate">
                  It is kept apart from your money. Send it back to the wallet and network it came from with one click.
                </p>
                <button type="button" onClick={refund} disabled={busy === "refund"} className={`${primary} mt-4`}>
                  {busy === "refund" ? "Sending it back…" : "Send back the extra"}
                </button>
              </div>
            ) : null}
            <div className="mt-6 flex flex-wrap gap-x-5 gap-y-3 text-[14.5px] font-medium">
              <Link href={invoiceLink("/receipt", net, run.business.account, run.id, run.words ?? { from: run.business.name, what: run.what })} className="text-navy-700 hover:underline">
                Open the receipt →
              </Link>
              <Link href={invoiceLink("/desk", net, run.business.account)} className="text-navy-700 hover:underline">
                Open your Desk →
              </Link>
              <button type="button" onClick={again} className="text-navy-700 hover:underline">
                Send another invoice →
              </button>
            </div>
          </>
        )}
        {problem}
        {error && !run?.id ? (
          <button type="button" onClick={() => { setError(null); setBusy(null); }} className="mt-3 text-[13.5px] font-medium text-navy-700 hover:underline">
            Go back
          </button>
        ) : null}
      </section>

      <aside className="h-fit rounded-3xl border border-line bg-white p-6 sm:p-7" aria-live="polite">
        <h2 className="mb-5 text-[15px] font-semibold text-ink">Live, step by step</h2>
        <ol>
          <Step state={st(!!run, busy === "account" || busy === "contract")} title="Your business account">
            {run ? (run.openTx ? <Proof href={stellarTx(run.openTx)} /> : "Already open") : busy === "contract" ? "Opening it on Stellar" : protection === "passkey" ? "Follow your device's prompt" : "Getting a test account"}
          </Step>
          <Step state={st(!!run?.id, busy === "invoice")} title="Your invoice">
            {run?.invoiceTx ? <Proof href={stellarTx(run.invoiceTx)} /> : null}
          </Step>
          <Step state={st(!!run?.payment, busy === "pay")} title={run?.payment ? `Customer sent ${Number(run.payment.amount).toFixed(2)} on Base` : "The customer pays on Base"}>
            {run?.payment ? <Proof href={run.payment.url} /> : null}
          </Step>
          <Step state={st(!!move && move.stage !== "moving" || paid, !!run?.payment)} title="Crossing to Stellar">
            {move ? <Proof href={move.moveUrl} /> : run?.payment ? "Collecting the payment" : null}
          </Step>
          <Step state={st(paid, !!move && move.stage !== "moving")} title="Invoice paid" last={!run?.refundTx && !surplus}>
            {paid && run?.paidTx ? <Proof href={stellarTx(run.paidTx)} /> : null}
          </Step>
          {run?.refundTx || surplus > 0n ? (
            <Step state={st(back?.stage === "returned", !!run?.refundTx || busy === "refund")} title="Extra money sent back" last>
              {back?.stage === "returned" ? (
                <span className="flex flex-wrap gap-x-4">
                  <Proof href={stellarTx(run!.refundTx ?? back.startTx)}>Sent from Stellar</Proof>
                  {back.arrivedUrl ? <Proof href={back.arrivedUrl}>Arrived on Base</Proof> : null}
                </span>
              ) : run?.refundTx ? (
                <Proof href={stellarTx(run.refundTx)}>On its way to the customer</Proof>
              ) : null}
            </Step>
          ) : null}
        </ol>
      </aside>
    </div>
  );
}
