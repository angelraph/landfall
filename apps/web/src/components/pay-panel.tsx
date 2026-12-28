"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { contractBytes32, encodeHook } from "@/lib/cctp";
import { depotFor, type DepotChain } from "@/lib/config";
import { depotAddress, evmUsdcBalance, isEvmAddress, looksMistyped } from "@/lib/depot";
import { payFromEvmWallet } from "@/lib/evm-wallet";
import { activeAccount, activeNetwork as net, useQueryParam, withNetwork } from "@/lib/hooks";
import { useVerifiedWords } from "@/lib/invoice-link";
import { leave, settle, type Progress } from "@/lib/progress";
import { isGenuine, readInvoice, usdc, type InvoiceView } from "@/lib/stellar";
import { invoiceWAddress } from "@/lib/strkey";
import { connectExtension, signAndSend, type TxStep } from "@/lib/wallet";
import { findVarial } from "@/lib/wallets";
import { ArrowRight, Check, StatusPill } from "./ui";

/** Where the payer's money is. */
type Place = "app" | "wallet" | "stellar";

function Copy({ text, label = "Copy" }: { text: string; label?: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        navigator.clipboard?.writeText(text).then(() => {
          setOk(true);
          setTimeout(() => setOk(false), 1400);
        });
      }}
      className="h-9 shrink-0 rounded-full border border-line bg-white px-4 text-[13px] font-medium text-ink hover:bg-white/60"
    >
      {ok ? "Copied" : label}
    </button>
  );
}

function Qr({ value }: { value: string }) {
  const [svg, setSvg] = useState<string>("");
  useEffect(() => {
    let alive = true;
    import("qrcode").then((q) =>
      q
        .toString(value, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#0A1F44", light: "#ffffff" } })
        .then((s) => alive && setSvg(s)),
    );
    return () => {
      alive = false;
    };
  }, [value]);
  return (
    <div
      role="img"
      aria-label="QR code of the address"
      className="aspect-square w-[156px] shrink-0 rounded-xl bg-white p-3 ring-1 ring-line [&_svg]:h-full [&_svg]:w-full"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

const STEP_LABEL: Record<TxStep, string> = {
  building: "Preparing the payment…",
  signing: "Approve it in your wallet…",
  submitting: "Sending…",
  confirming: "Confirming…",
  done: "Payment sent",
};

/** One of the three things a payer needs to know. */
function Part({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section className="border-t border-line pt-6 first:border-0 first:pt-0">
      <h3 className="flex items-center gap-3 text-[15px] font-semibold text-ink">
        <span className="grid h-6 w-6 place-items-center rounded-full bg-ink text-[12px] font-medium text-white">{n}</span>
        {title}
      </h3>
      <div className="mt-3 sm:pl-9">{children}</div>
    </section>
  );
}

function AddressBox({ label, address, problem }: { label: string; address: string | null; problem?: string | null }) {
  return (
    <div className="flex flex-col gap-4 rounded-2xl bg-mist p-4 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <p className="text-[12.5px] text-slate">{label}</p>
        <p className={`mt-1.5 break-all font-mono text-[14px] leading-relaxed ${problem ? "text-rose" : "text-ink"}`}>
          {problem ?? address ?? "Getting the address…"}
        </p>
        {address ? (
          <div className="mt-3">
            <Copy text={address} label="Copy address" />
          </div>
        ) : null}
      </div>
      {address ? <Qr value={address} /> : null}
    </div>
  );
}

function Details({ rows, children }: { rows: [string, string][]; children: ReactNode }) {
  return (
    <details className="group mt-8 rounded-2xl border border-line">
      <summary className="cursor-pointer list-none px-5 py-3.5 text-[13.5px] font-medium text-slate hover:text-ink [&::-webkit-details-marker]:hidden">
        <span className="mr-2 inline-block transition-transform group-open:rotate-90">›</span>Technical details
      </summary>
      <div className="border-t border-line px-5 py-4">
        <div className="text-[13px] leading-relaxed text-slate">{children}</div>
        <dl className="mt-4 divide-y divide-line border-y border-line">
          {rows.map(([k, v]) => (
            <div key={k} className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-center sm:gap-4">
              <dt className="w-44 shrink-0 text-[12.5px] text-slate">{k}</dt>
              <dd className="min-w-0 flex-1 break-all font-mono text-[12px] text-ink">{v}</dd>
              {/^0x|^[CW][A-Z2-7]{50}/.test(v) ? <Copy text={v} /> : null}
            </div>
          ))}
        </dl>
      </div>
    </details>
  );
}

/** Rounded up to the next cent, with Circle's transfer fee (about 0.013%) covered. */
function crossChainAmount(due: bigint): string {
  if (due <= 0n) return "0.00";
  const cents = (due + due / 5000n + 99_999n) / 100_000n;
  return `${cents / 100n}.${String(cents % 100n).padStart(2, "0")}`;
}

export function PayPanel() {
  const q = useQueryParam("id");
  const [idInput, setIdInput] = useState("");
  const [id, setId] = useState<number | null>(null);
  const [inv, setInv] = useState<InvoiceView | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [place, setPlace] = useState<Place | null>(null);
  const [chainName, setChainName] = useState<string | null>(null);
  const [refundTo, setRefundTo] = useState("");
  const [depot, setDepot] = useState<string | null>(null);
  const [depotErr, setDepotErr] = useState<string | null>(null);

  const [step, setStep] = useState<TxStep | null>(null);
  const [busy, setBusy] = useState(false);
  const [txErr, setTxErr] = useState<string | null>(null);
  const [tx, setTx] = useState<{ url: string } | null>(null);
  /** The payer has sent something, or money was seen at the address: watch until it is credited. */
  const [watching, setWatching] = useState(false);
  const [progress, setProgress] = useState<Progress | null>(null);

  const words = useVerifiedWords(inv?.reference);
  const chains = net.depot ? net.depot.chains.filter((c) => c.live) : [];
  const chain: DepotChain | undefined = chains.find((c) => c.name === chainName) ?? chains[0];
  const test = net.id === "testnet";

  useEffect(() => {
    if (q === undefined) return;
    const n = q ? Number(q) : activeAccount() ? null : 2;
    if (n && Number.isInteger(n) && n > 0) {
      setId(n);
      setIdInput(String(n));
    }
  }, [q]);

  const load = useCallback(async (n: number) => {
    setErr(null);
    try {
      const [genuine, invoice] = await Promise.all([isGenuine(net, net.landfall!), readInvoice(net, n)]);
      // A contract that only looks like ours could take the money and show anything.
      if (!genuine) {
        setErr("This link doesn't belong to a Landfall account. Don't pay it. Ask the business for a new link.");
        return;
      }
      setInv(invoice);
    } catch {
      setInv(null);
      setErr(`We couldn't find invoice ${n} on ${net.label.toLowerCase()}. Check the link you were sent.`);
    }
  }, []);
  useEffect(() => {
    if (id) void load(id);
  }, [id, load]);

  const due = inv ? inv.amount - inv.applied : 0n;
  const payable = !!inv && (inv.status === "Open" || inv.status === "Partial");

  // The deposit address, and any money waiting there.
  const goodRefund = place === "wallet" && isEvmAddress(refundTo) ? refundTo : "";
  const wantDepot = !!place && place !== "stellar";
  const firstChain = chains[0];
  useEffect(() => {
    if (!wantDepot || !id || !firstChain) return;
    let live = true;
    let timer: ReturnType<typeof setInterval> | undefined;
    setDepot(null);
    setDepotErr(null);
    depotAddress(net, firstChain, id, goodRefund)
      .then((a) => {
        if (!live) return;
        setDepot(a);
        const poll = () =>
          net.depot!.chains
            .filter((c) => c.live)
            .forEach((c) =>
              evmUsdcBalance(c, a)
                .then((b) => live && b >= 10_000n && setWatching(true))
                .catch(() => {}),
            );
        poll();
        timer = setInterval(poll, 8000);
      })
      .catch(() => live && setDepotErr(`${firstChain.name} did not answer. Please reload in a moment.`));
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [wantDepot, id, goodRefund, firstChain]);

  // While a payment is on its way: ask the hosted service to move it along, and watch the invoice.
  useEffect(() => {
    if (!watching || !id || !payable) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const p = await settle({ network: net.id, account: net.landfall!, id, refundTo: goodRefund || undefined }).catch(() => null);
        if (alive && p) setProgress(p);
        const v = await readInvoice(net, id);
        if (alive) setInv(v);
      } catch {
        /* a network was busy; ask again */
      }
      if (alive) timer = setTimeout(tick, 3500);
    };
    void tick();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [watching, id, payable, goodRefund]);

  // The payer often switches to another app to pay, and may never come back to this page.
  const expecting = payable && (watching || (place !== "stellar" && !!depot));
  useEffect(() => {
    if (!expecting || !id) return;
    const onHide = () => document.visibilityState === "hidden" && leave({ network: net.id, account: net.landfall!, id, refundTo: goodRefund || undefined });
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [expecting, id, goodRefund]);

  // The page gets much shorter when it changes to a status, so bring the status into view.
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (watching) panel.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [watching, payable]);

  const w = id ? invoiceWAddress(net.landfall!, id) : "";
  const cross = crossChainAmount(due);
  const exact = usdc(due > 0n ? due : 0n, 7).replace(/,/g, "").replace(/0{1,5}$/, "");

  async function attempt(work: () => Promise<string>) {
    setTxErr(null);
    setTx(null);
    setBusy(true);
    try {
      setTx({ url: await work() });
      setWatching(true);
    } catch (e) {
      setStep(null);
      setTxErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  /** One contract call: the invoice updates in the same transaction. */
  const payStellar = () =>
    attempt(async () => {
      const from = await connectExtension(net);
      const { hash } = await signAndSend(
        net,
        from,
        net.landfall!,
        "pay",
        (b) => [new b.Address(from).toScVal(), b.nativeToScVal(id, { type: "u64" }), b.nativeToScVal(due, { type: "i128" })],
        setStep,
      );
      return `${net.explorer}/tx/${hash}`;
    });

  /** A plain transfer from a browser wallet, with that wallet as the address for refunds. */
  const payEvm = () =>
    attempt(async () => {
      const { hash } = await payFromEvmWallet(chain!, cross, async (payer) => {
        setRefundTo(payer);
        return depotAddress(net, chain!, id!, payer);
      });
      return `${chain!.explorer}/tx/${hash}`;
    });

  const places: { k: Place; t: string; d: string }[] = [
    ...(chains.length
      ? ([
          { k: "app", t: "In an exchange or app", d: "Such as Coinbase, Binance or any app that can send USDC" },
          { k: "wallet", t: `In a wallet on ${chains.map((c) => c.short).join(" or ")}`, d: "Such as MetaMask, Rabby or Coinbase Wallet" },
        ] as const)
      : []),
    { k: "stellar", t: "In a Stellar wallet", d: "Such as Varial, LOBSTR or xBull" },
  ];

  const stage = progress?.moves.some((m) => m.stage !== "moving") ? 2 : progress?.moves.length ? 1 : 0;
  const onTheWay = (
    <div className="rounded-3xl border border-line bg-white p-6 sm:p-9" aria-live="polite">
      <div className="flex items-center gap-4">
        <span className="h-9 w-9 animate-spin rounded-full border-[3px] border-line border-t-teal motion-reduce:animate-none" />
        <h2 className="text-[22px] font-semibold tracking-tight text-ink">
          {["Looking for your payment", "Your payment is on its way", "Almost there"][stage]}
        </h2>
      </div>
      <p className="mt-4 max-w-xl text-[14.5px] leading-relaxed text-slate">
        {stage === 0
          ? "As soon as the money reaches the address, this page moves on by itself. Exchanges can take a few minutes to send."
          : "It usually takes under a minute from here. You can close this page: the payment finishes without it."}
      </p>
      <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-[13.5px] font-medium">
        {tx ? (
          <a href={tx.url} target="_blank" rel="noreferrer" className="text-navy-700 hover:underline">
            See your transaction ↗
          </a>
        ) : null}
        {progress?.moves[0] ? (
          <a href={progress.moves[0].moveUrl} target="_blank" rel="noreferrer" className="text-navy-700 hover:underline">
            See it moving to Stellar ↗
          </a>
        ) : null}
        {stage === 0 && !tx ? (
          <button type="button" onClick={() => setWatching(false)} className="text-navy-700 hover:underline">
            Show the address again
          </button>
        ) : null}
      </div>
    </div>
  );

  const done = inv ? (
    <div className="rounded-3xl border border-line bg-white p-6 sm:p-9">
      <div className="flex items-center gap-4">
        <span className={`grid h-11 w-11 place-items-center rounded-full ${inv.status === "Void" ? "bg-line text-slate" : "bg-teal text-navy-900"}`}>
          <Check className="h-5 w-5" />
        </span>
        <h2 className="text-[24px] font-semibold tracking-tight text-ink">
          {inv.status === "Void" ? "This invoice was cancelled" : "This invoice is paid"}
        </h2>
      </div>
      <p className="mt-4 max-w-xl text-[14.5px] leading-relaxed text-slate">
        {inv.status === "Void"
          ? "Please don't send money to it. Ask the business for a new invoice."
          : inv.surplus > 0n
            ? `${usdc(inv.surplus)} more than the invoice was received. It is kept apart, and the business can send it back.`
            : "There is nothing more to do. Please don't send money to it again."}
      </p>
      <Link href={withNetwork(`/receipt?id=${inv.id}`)} className="mt-5 inline-flex h-11 items-center gap-2 rounded-full bg-ink px-5 text-[14.5px] font-medium text-white hover:bg-navy-700">
        View the receipt <ArrowRight />
      </Link>
    </div>
  ) : null;

  const failure = txErr ? (
    <p role="alert" className="mt-4 rounded-2xl bg-rose/10 px-4 py-3 text-[13.5px] text-[#a52c40]">
      {txErr}
    </p>
  ) : null;
  const sentButton = (
    <button
      type="button"
      onClick={() => setWatching(true)}
      className="mt-4 h-11 rounded-full border border-line px-5 text-[14px] font-medium text-ink hover:bg-mist"
    >
      I&apos;ve sent it
    </button>
  );

  return (
    <div className="grid gap-6 lg:grid-cols-[360px_1fr] [&>*]:min-w-0">
      <aside className="h-fit rounded-3xl border border-line bg-white p-6 lg:sticky lg:top-24">
        {err ? (
          <p className="text-[14px] text-rose">{err}</p>
        ) : inv ? (
          <>
            <div className="flex items-center justify-between gap-3">
              <span className="text-[13px] text-slate">Invoice {inv.id}</span>
              <StatusPill status={inv.status} />
            </div>
            {words ? (
              <div className="mt-5">
                <p className="break-words text-[18px] font-semibold tracking-tight text-ink">{words.what}</p>
                <p className="mt-1 break-words text-[14px] text-slate">From {words.from}</p>
              </div>
            ) : null}
            <p className="mt-5 text-[13px] text-slate">{payable ? "To pay" : "Invoice total"}</p>
            <p className="mt-1 text-[38px] font-semibold tracking-tight text-ink tabular-nums">${usdc(payable ? due : inv.amount)}</p>
            <p className="text-[12.5px] leading-relaxed text-slate">
              in digital dollars (USDC), a token designed to be worth one US dollar{test ? ". This is a test invoice: the money has no value" : ""}.
            </p>
            {inv.applied > 0n && payable ? (
              <div className="mt-4 h-2 overflow-hidden rounded-full bg-line">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-cyan to-teal transition-[width] duration-700"
                  style={{ width: `${inv.amount > 0n ? Number((inv.applied * 1000n) / inv.amount) / 10 : 0}%` }}
                />
              </div>
            ) : null}
            <dl className="mt-5 grid grid-cols-2 gap-y-2 border-t border-line pt-4 text-[13px]">
              {inv.applied > 0n && payable ? (
                <>
                  <dt className="text-slate">Already paid</dt>
                  <dd className="text-right tabular-nums text-ink">${usdc(inv.applied)}</dd>
                </>
              ) : null}
              <dt className="text-slate">Due date</dt>
              <dd className="text-right text-ink">
                {inv.due ? new Date(inv.due * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "None"}
              </dd>
            </dl>
            <Link href={withNetwork(`/receipt?id=${inv.id}`)} className="mt-4 inline-block text-[13px] font-medium text-navy-700 hover:underline">
              Receipt and history →
            </Link>
          </>
        ) : id ? (
          <div className="space-y-3" aria-label="Loading the invoice">
            <div className="h-4 w-24 animate-pulse rounded bg-line" />
            <div className="h-9 w-40 animate-pulse rounded bg-line" />
            <div className="h-24 w-full animate-pulse rounded bg-line/60" />
          </div>
        ) : (
          <p className="text-[14px] leading-relaxed text-slate">Open the payment link you were sent, or type the invoice number.</p>
        )}
        <form
          className="mt-6 flex gap-2 border-t border-line pt-5"
          onSubmit={(e) => {
            e.preventDefault();
            const n = Number(idInput);
            if (!Number.isInteger(n) || n < 1 || n === id || busy) return;
            setPlace(null);
            setWatching(false);
            setProgress(null);
            setTx(null);
            setTxErr(null);
            setStep(null);
            setInv(null);
            setId(n);
            window.history.replaceState(null, "", withNetwork(`/pay?id=${n}`));
          }}
        >
          <label className="sr-only" htmlFor="inv">
            Invoice number
          </label>
          <input
            id="inv"
            inputMode="numeric"
            value={idInput}
            onChange={(e) => setIdInput(e.target.value.replace(/\D/g, ""))}
            placeholder="Another invoice number"
            className="h-10 min-w-0 flex-1 rounded-full border border-line bg-mist px-4 text-[14px] text-ink outline-none focus:border-navy-700"
          />
          <button className="h-10 rounded-full border border-line px-4 text-[13.5px] font-medium text-ink hover:bg-mist">Open</button>
        </form>
      </aside>

      <div ref={panel} className="scroll-mt-24">
      {err ? null : inv && !payable ? (
        done
      ) : watching ? (
        onTheWay
      ) : (
        <section className="rounded-3xl border border-line bg-white p-6 sm:p-9">
          <h2 className="text-[24px] font-semibold tracking-tight text-ink">Where is your money?</h2>
          <div className="mt-5 grid gap-3 sm:grid-cols-3" role="group" aria-label="Where is your money?">
            {places.map((p) => (
              <button
                key={p.k}
                type="button"
                aria-pressed={place === p.k}
                disabled={!payable || busy}
                onClick={() => {
                  setPlace(p.k);
                  if (p.k === "stellar") void findVarial();
                  setTxErr(null);
                }}
                className={`rounded-2xl border p-4 text-left transition-colors disabled:opacity-60 ${
                  place === p.k ? "border-teal bg-teal/8 ring-1 ring-teal" : "border-line hover:border-navy-700/40 hover:bg-mist"
                }`}
              >
                <span className="block text-[15px] font-semibold text-ink">{p.t}</span>
                <span className="mt-1 block text-[12.5px] leading-snug text-slate">{p.d}</span>
              </button>
            ))}
          </div>

          {place && wantDepot && chain ? (
            <div className="mt-8 space-y-6">
              {place === "wallet" ? (
                <div className="rounded-2xl border border-teal/40 bg-teal/8 p-5">
                  <p className="text-[15px] font-medium text-ink">The quickest way</p>
                  <p className="mt-1 text-[13.5px] leading-relaxed text-slate">
                    Your wallet opens with everything filled in. You check it and approve one transfer.
                  </p>
                  <div className="mt-4 flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={payEvm}
                      disabled={busy}
                      className="h-12 rounded-full bg-teal px-6 text-[15px] font-semibold text-navy-900 transition-colors hover:bg-[#3fe3c3] disabled:opacity-60"
                    >
                      {busy ? "Check your wallet…" : `Pay $${cross} with my wallet`}
                    </button>
                    {chains.length > 1 ? (
                      <select
                        aria-label="Network to pay from"
                        value={chain.name}
                        onChange={(e) => setChainName(e.target.value)}
                        className="h-12 rounded-full border border-line bg-white px-4 text-[14px] text-ink outline-none"
                      >
                        {chains.map((c) => (
                          <option key={c.name} value={c.name}>
                            on {c.name}
                          </option>
                        ))}
                      </select>
                    ) : null}
                  </div>
                  {failure}
                </div>
              ) : null}
              <Part n={1} title="How much to send">
                <div className="flex flex-wrap items-center gap-3">
                  <p className="text-[24px] font-semibold tracking-tight text-ink tabular-nums">{cross} USDC</p>
                  <Copy text={cross} label="Copy amount" />
                </div>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate">
                  This covers the invoice and the transfer fee (about 0.02%), rounded up to the next cent.
                  {place === "app" ? " If your exchange takes its own fee out of the amount, add that on top." : ""}
                </p>
              </Part>
              <Part n={2} title="Where to send it">
                {place === "wallet" ? (
                  <label className="mb-4 block">
                    <span className="text-[13.5px] text-ink">Your wallet address, so extra money can come back to you (optional)</span>
                    <input
                      value={refundTo}
                      onChange={(e) => setRefundTo(e.target.value.trim())}
                      placeholder="0x…"
                      className="mt-2 h-11 w-full rounded-full border border-line bg-mist px-4 font-mono text-[13px] text-ink outline-none focus:border-navy-700"
                    />
                    <span className={`mt-1.5 block text-[12.5px] ${refundTo && !goodRefund ? "text-rose" : "text-slate"}`}>
                      {looksMistyped(refundTo) ? "This address has a mistake in it. Please copy it from your wallet again." : refundTo && !goodRefund ? "That doesn't look like a wallet address yet." : "Fill this in first: it changes the address below."}
                    </span>
                  </label>
                ) : null}
                <AddressBox label={`This invoice's own address on ${chains.map((c) => c.short).join(" and ")}`} address={refundTo && !goodRefund && place === "wallet" ? null : depot} problem={depotErr} />
                <ul className="mt-3 space-y-1.5 text-[13.5px] leading-relaxed text-ink">
                  <li>
                    <strong className="font-semibold">Coin:</strong> USDC only. Any other coin could be lost.
                  </li>
                  <li>
                    <strong className="font-semibold">Network:</strong> {chains.map((c) => c.name).join(" or ")} only. When{" "}
                    {place === "app" ? "your exchange asks for a network" : "you send"}, choose {chains.length > 1 ? "one of these" : "this one"}.
                  </li>
                  <li>
                    <strong className="font-semibold">Memo or tag:</strong> leave it empty. The address already belongs to this invoice.
                  </li>
                </ul>
              </Part>
              <Part n={3} title="What happens next">
                <p className="text-[13.5px] leading-relaxed text-slate">
                  This page notices the money by itself, and the invoice is usually marked paid about a minute after it arrives. If you send too
                  much, the extra is kept apart
                  {place === "app"
                    ? " and the business can return it. Exchanges often can't receive returns at the address they send from, so ask the business if that happens."
                    : " and the business can send it back to you."}
                </p>
                {sentButton}
              </Part>
              <Details
                rows={[
                  ["Deposit address", depot ?? "-"],
                  ["Factory (same on every chain)", depotFor(net, net.landfall!).factory],
                  ["Circle domain of Stellar", String(net.cctp.domain)],
                  ["mintRecipient", contractBytes32(net.landfall!)],
                  ["hookData", id ? encodeHook(id, goodRefund ? { domain: 6, evmAddress: goodRefund } : undefined) : "-"],
                ]}
              >
                The deposit address is a CREATE2 contract address worked out from the business&apos;s Landfall contract, the invoice number and the
                refund address. It is immutable, has no owner and can only send to this invoice. Anyone may flush it into Circle CCTP v2, which burns
                the USDC there and mints it on Stellar, where the contract credits the amount that really arrived. The hook shown is for Base; it
                carries domain 3 when the payment comes from Arbitrum. A contract can also skip the address and call{" "}
                <code className="font-mono">depositForBurnWithHook</code> with these values, using the recipient as the destination caller too.
              </Details>
            </div>
          ) : null}

          {place === "stellar" && id ? (
            <div className="mt-8 space-y-6">
              <div className="rounded-2xl border border-teal/40 bg-teal/8 p-5">
                <p className="text-[15px] font-medium text-ink">The quickest way: pay from your wallet with one approval</p>
                <button
                  type="button"
                  onClick={payStellar}
                  disabled={busy}
                  className="mt-4 h-12 rounded-full bg-teal px-6 text-[15px] font-semibold text-navy-900 transition-colors hover:bg-[#3fe3c3] disabled:opacity-60"
                >
                  {busy ? (step ? STEP_LABEL[step] : "Check your wallet…") : `Pay $${usdc(due)} with my wallet`}
                </button>
                {failure}
                {test ? (
                  <p className="mt-3 text-[12.5px] text-slate">
                    This needs test USDC, free from{" "}
                    <a href="https://faucet.circle.com" target="_blank" rel="noreferrer" className="text-navy-700 hover:underline">
                      Circle&apos;s faucet
                    </a>
                    .
                  </p>
                ) : null}
              </div>
              <Part n={1} title="Or send it yourself. How much">
                <div className="flex flex-wrap items-center gap-3">
                  <p className="text-[24px] font-semibold tracking-tight text-ink tabular-nums">{exact} USDC</p>
                  <Copy text={exact} label="Copy amount" />
                </div>
              </Part>
              <Part n={2} title="Where to send it">
                <AddressBox label="This invoice's own address on Stellar" address={w} />
                <ul className="mt-3 space-y-1.5 text-[13.5px] leading-relaxed text-ink">
                  <li>
                    <strong className="font-semibold">Coin:</strong> USDC only, on {test ? "Stellar's test network" : "Stellar"}.
                  </li>
                  <li>
                    <strong className="font-semibold">Memo:</strong> leave it empty. The invoice number is built into the address.
                  </li>
                  <li>
                    <strong className="font-semibold">If your wallet says the address is not valid:</strong> it doesn&apos;t support this newer kind
                    yet. Use one of the other options above.
                  </li>
                </ul>
              </Part>
              <Part n={3} title="What happens next">
                <p className="text-[13.5px] leading-relaxed text-slate">The invoice is usually marked paid within seconds. This page updates by itself.</p>
                {sentButton}
              </Part>
              <Details
                rows={[
                  ["Invoice address (W…)", w],
                  ["Landfall contract", net.landfall!],
                  ["USDC contract", net.usdc],
                ]}
              >
                The address is a CAP-84 muxed contract address: the Landfall contract with the invoice number inside. A plain USDC transfer to it emits
                the number as <code className="font-mono">to_muxed_id</code>; the business&apos;s operator then calls{" "}
                <code className="font-mono">attribute</code>, which accepts each transfer once. The wallet button calls{" "}
                <code className="font-mono">pay</code> instead, which credits the invoice in the same transaction.{" "}
                <a
                  className="text-navy-700 hover:underline"
                  href={`web+stellar:pay?destination=${w}&amount=${exact}&asset_code=USDC&asset_issuer=${net.usdcIssuer}&network_passphrase=${encodeURIComponent(net.passphrase)}`}
                >
                  Open in a SEP-7 wallet
                </a>
              </Details>
            </div>
          ) : null}

          {!place && payable ? (
            <p className="mt-6 text-[13.5px] leading-relaxed text-slate">
              Not sure? If you bought USDC on an exchange and haven&apos;t moved it, choose the first one.
            </p>
          ) : null}
        </section>
      )}
      </div>
    </div>
  );
}