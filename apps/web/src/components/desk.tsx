"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { businessFor } from "@/lib/business";
import { REAL_MONEY } from "@/lib/config";
import { activeAccount, activeNetwork as net, refreshContract, useContract, withNetwork } from "@/lib/hooks";
import { createInvoice, invoiceLink, privateWords, rememberWords } from "@/lib/invoice-link";
import { settle } from "@/lib/progress";
import { readOperator, usdc, type InvoiceView } from "@/lib/stellar";
import { invoiceWAddress, shortAddr } from "@/lib/strkey";
import { connectWallet, signAndSend, toStroops } from "@/lib/wallet";
import { findVarial } from "@/lib/wallets";
import { InvoiceTable } from "./invoice-table";
import { ActivityFeed } from "./activity-feed";
import { OpenAccountCard } from "./open-account-card";
import { OperatorCard } from "./operator-card";
import { CashOutCard } from "./cash-out-card";
import { ShareInvoice } from "./share-link";
import { StatementCard } from "./statement-card";
import { WithdrawCard } from "./withdraw-card";
import { Ticker } from "./live";

function Stat({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="rounded-2xl border border-line bg-white p-4 sm:p-5">
      <p className="text-[12.5px] text-slate">{label}</p>
      <p className="mt-2 text-[20px] font-semibold tracking-tight text-ink tabular-nums sm:text-[26px]">{value}</p>
      <p className="mt-1 text-[12px] leading-snug text-slate-light">{hint}</p>
    </div>
  );
}

function CreateInvoice({ owner }: { owner: string }) {
  const [what, setWhat] = useState("");
  const [from, setFrom] = useState("");
  const [amount, setAmount] = useState("");
  const [due, setDue] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [made, setMade] = useState<{ id: number; link: string; hash: string; from: string; what: string } | null>(null);

  useEffect(() => setFrom(businessFor(net.landfall)?.name ?? ""), []);

  async function create(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    setMade(null);
    setBusy(true);
    try {
      const value = toStroops(amount);
      if (value <= 0n) throw new Error("Enter an amount above zero.");
      if (net.id === "mainnet" && (value < toStroops(String(REAL_MONEY.min)) || value > toStroops(String(REAL_MONEY.max))))
        throw new Error(`For now, live invoices can be from $${REAL_MONEY.min} to $${REAL_MONEY.max}.`);
      const signer = await connectWallet(net, owner);
      if (signer !== owner) throw new Error(`Only this business's owner can create invoices. Switch your wallet to ${shortAddr(owner, 5, 5)}.`);
      const words = privateWords(from, what);
      // A due date means the end of that day where the business is.
      const dueAt = due ? Math.floor(new Date(`${due}T23:59:59`).getTime() / 1000) : 0;
      const { id, hash } = await createInvoice(net, owner, net.landfall!, value, dueAt, words);
      rememberWords(net.landfall!, id, words);
      setMade({ id, hash, from: words.from, what: words.what, link: `${window.location.origin}${invoiceLink("/pay", net, activeAccount(), id, words)}` });
      setWhat("");
      setAmount("");
      setDue("");
      refreshContract();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const field = "mt-1.5 h-10 w-full rounded-full border border-line bg-mist px-4 text-[14px] text-ink outline-none focus:border-navy-700";
  return (
    <div className="rounded-2xl border border-line bg-white p-4 sm:p-5">
      <h3 className="text-[15px] font-semibold text-ink">Create an invoice</h3>
      <form onSubmit={create} className="mt-3 grid gap-3 text-[12.5px] font-medium text-ink">
        <label>
          Your business name
          <input value={from} onChange={(e) => setFrom(e.target.value)} required maxLength={60} placeholder="Ada Design Studio" className={field} />
        </label>
        <label>
          What is it for?
          <input value={what} onChange={(e) => setWhat(e.target.value)} required maxLength={120} placeholder="Website design" className={field} />
        </label>
        <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
          <label>
            Amount in dollars
            <input value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))} required inputMode="decimal" placeholder="50.00" className={field} />
          </label>
          <label>
            Due date (optional)
            <input type="date" value={due} onChange={(e) => setDue(e.target.value)} className={field} />
          </label>
        </div>
        <button disabled={busy} className="mt-1 h-11 rounded-full bg-teal text-[14px] font-semibold text-navy-900 hover:bg-[#3fe3c3] disabled:opacity-60">
          {busy ? "Creating…" : "Create invoice"}
        </button>
      </form>
      {made ? (
        <div className="mt-4 rounded-xl bg-teal/10 p-3.5" role="status">
          <p className="text-[13.5px] font-medium text-ink">Invoice {made.id} is ready. Send this link to your customer:</p>
          <p className="mt-1.5 break-all font-mono text-[11.5px] leading-relaxed text-slate">{made.link}</p>
          <div className="mt-2.5">
            <ShareInvoice link={made.link} from={made.from} what={made.what} />
          </div>
          <div className="mt-3 text-[13px] font-medium">
            <a href={`${net.explorer}/tx/${made.hash}`} target="_blank" rel="noreferrer" className="text-navy-700 hover:underline">
              Transaction ↗
            </a>
          </div>
        </div>
      ) : null}
      {err ? (
        <p role="alert" className="mt-3 text-[12.5px] text-rose">
          {err}
        </p>
      ) : (
        <p className="mt-3 text-[12px] leading-relaxed text-slate">
          The names stay in the link. Only a fingerprint of them, and the amount, go on the public record.
          {net.id === "mainnet" ? ` While our independent security review is still to come, an invoice can be from $${REAL_MONEY.min} to $${REAL_MONEY.max}.` : ""}
        </p>
      )}
    </div>
  );
}

/** Extra money customers sent, and one click to return it. Shown only when there is some. */
function SendBack({ invoices, owner }: { invoices: InvoiceView[]; owner: string }) {
  const [busy, setBusy] = useState<number | null>(null);
  const [to, setTo] = useState<Record<number, string>>({});
  const [msg, setMsg] = useState<{ ok: boolean; text: string; hash?: string } | null>(null);
  const over = invoices.filter((i) => i.surplus > 0n);
  if (!over.length && !msg) return null;

  async function send(inv: InvoiceView) {
    setMsg(null);
    setBusy(inv.id);
    try {
      const signer = await connectWallet(net, owner);
      const operator = signer === owner ? null : await readOperator(net);
      if (signer !== owner && signer !== operator) throw new Error(`Switch your wallet to the owner account (${shortAddr(owner, 5, 5)}) and try again.`);
      const dest = (to[inv.id] ?? "").trim();
      if (!inv.hasRefundRoute && !/^[GCMW][A-Z2-7]{55,}$/.test(dest)) throw new Error("Enter the customer's Stellar address (it starts with G).");
      const { hash } = await signAndSend(net, signer, net.landfall!, inv.hasRefundRoute ? "refund_cctp" : "refund_stellar", (b) => {
        const head = [new b.Address(signer).toScVal(), b.nativeToScVal(inv.id, { type: "u64" })];
        return inv.hasRefundRoute
          ? [...head, b.nativeToScVal(0n, { type: "i128" })]
          : [...head, new b.Address(dest).toScVal(), b.nativeToScVal(inv.surplus, { type: "i128" })];
      });
      refreshContract();
      const amount = usdc(inv.surplus);
      setMsg({ ok: true, hash, text: inv.hasRefundRoute ? `$${amount} is on its way back to the network it came from.` : `$${amount} was sent back.` });
      if (inv.hasRefundRoute) {
        // Deliver it on the customer's network. If this page closes first, the scheduled job does it.
        for (let i = 0; i < 20; i++) {
          const p = await settle({ network: net.id, account: net.landfall!, id: inv.id }).catch(() => null);
          if (p?.refunds.some((r) => r.startTx === hash && r.stage === "returned")) {
            setMsg({ ok: true, hash, text: `$${amount} is back in the customer's wallet.` });
            break;
          }
          await new Promise((r) => setTimeout(r, 4000));
        }
      }
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="rounded-2xl border border-cyan/40 bg-cyan/8 p-4 sm:p-5">
      <h3 className="text-[15px] font-semibold text-ink">Customers paid too much</h3>
      <p className="mt-1 text-[13px] leading-relaxed text-slate">Extra money is kept apart from yours until you send it back.</p>
      <ul className="mt-3 space-y-3">
        {over.map((i) => (
          <li key={i.id} className="rounded-xl bg-white p-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[13.5px] text-ink">
                Invoice {i.id}: <strong className="font-semibold tabular-nums">${usdc(i.surplus)}</strong> extra
              </span>
              <button
                type="button"
                onClick={() => send(i)}
                disabled={busy !== null}
                className="h-9 shrink-0 rounded-full bg-ink px-4 text-[13px] font-medium text-white disabled:opacity-60"
              >
                {busy === i.id ? "Sending…" : "Send it back"}
              </button>
            </div>
            {i.hasRefundRoute ? null : (
              <input
                aria-label={`Customer's Stellar address for invoice ${i.id}`}
                value={to[i.id] ?? ""}
                onChange={(e) => setTo((m) => ({ ...m, [i.id]: e.target.value }))}
                placeholder="Customer's Stellar address (G…)"
                className="mt-2 h-9 w-full rounded-full border border-line bg-mist px-4 font-mono text-[12px] text-ink outline-none"
              />
            )}
          </li>
        ))}
      </ul>
      {msg ? (
        <p role="status" className={`mt-3 text-[12.5px] ${msg.ok ? "text-ink" : "text-rose"}`}>
          {msg.text}{" "}
          {msg.hash ? (
            <a href={`${net.explorer}/tx/${msg.hash}`} target="_blank" rel="noreferrer" className="font-medium text-navy-700 hover:underline">
              Transaction ↗
            </a>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}

/** Cancel an invoice nobody has paid towards. Shown only when there is one. */
function CancelInvoice({ invoices, owner }: { invoices: InvoiceView[]; owner: string }) {
  const [id, setId] = useState("");
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string; hash?: string } | null>(null);
  const waiting = invoices.filter((i) => i.status === "Open" && i.received === 0n);
  if (!waiting.length && !msg) return null;

  async function cancel() {
    setBusy(true);
    setMsg(null);
    try {
      const signer = await connectWallet(net, owner);
      if (signer !== owner) throw new Error(`Only this business's owner can cancel invoices. Switch your wallet to ${shortAddr(owner, 5, 5)}.`);
      const { hash } = await signAndSend(net, owner, net.landfall!, "void_invoice", (b) => [b.nativeToScVal(Number(id), { type: "u64" })]);
      setMsg({ ok: true, hash, text: `Invoice ${id} is cancelled. Its link now says so.` });
      setId("");
      refreshContract();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) });
    } finally {
      setSure(false);
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl border border-line bg-white p-4 sm:p-5">
      <h3 className="text-[15px] font-semibold text-ink">Cancel an invoice</h3>
      <p className="mt-1 text-[13px] leading-relaxed text-slate">Made a mistake? You can cancel any invoice nobody has paid yet. This can&apos;t be undone.</p>
      {waiting.length ? (
        <div className="mt-3 flex gap-2">
          <select
            aria-label="Invoice to cancel"
            value={id}
            disabled={busy}
            onChange={(e) => {
              setId(e.target.value);
              setSure(false);
            }}
            className="h-10 min-w-0 flex-1 rounded-full border border-line bg-mist px-4 text-[14px] text-ink outline-none focus:border-navy-700"
          >
            <option value="">Choose one</option>
            {waiting.map((i) => (
              <option key={i.id} value={i.id}>
                Invoice {i.id}, ${usdc(i.amount)}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={!id || busy}
            onClick={() => (sure ? cancel() : setSure(true))}
            className={`h-10 shrink-0 rounded-full px-4 text-[13px] font-medium disabled:opacity-50 ${sure ? "bg-rose text-white" : "border border-line text-ink hover:bg-mist"}`}
          >
            {busy ? "Cancelling…" : sure ? "Yes, cancel it" : "Cancel it"}
          </button>
        </div>
      ) : null}
      {msg ? (
        <p role="status" className={`mt-3 text-[12.5px] ${msg.ok ? "text-ink" : "text-rose"}`}>
          {msg.text}{" "}
          {msg.hash ? (
            <a href={`${net.explorer}/tx/${msg.hash}`} target="_blank" rel="noreferrer" className="font-medium text-navy-700 hover:underline">
              Transaction ↗
            </a>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}

/** Money lands in the Landfall account first, and people look for it in their wallet. So say where it is, at the top. */
function ReadyToWithdraw({ available }: { available: bigint }) {
  const show = () => {
    document.getElementById("withdraw")?.scrollIntoView({ block: "center" });
    document.getElementById("withdraw-amount")?.focus({ preventScroll: true });
  };
  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-teal/40 bg-teal/10 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
      <div>
        <h2 className="text-[16px] font-semibold text-ink">${usdc(available)} is ready to withdraw</h2>
        <p className="mt-1 text-[13px] leading-relaxed text-slate">Your customers&apos; payments wait in this Landfall account. Withdraw to move them to your own wallet.</p>
      </div>
      <button type="button" onClick={show} className="h-11 shrink-0 rounded-full bg-ink px-6 text-[14px] font-medium text-white">
        Withdraw
      </button>
    </div>
  );
}

function exportCsv(rows: InvoiceView[]) {
  const head = ["id", "status", "amount", "received", "applied", "surplus", "refunded", "due", "reference", "pay_in_address"];
  const lines = rows.map((i) =>
    [
      i.id,
      i.status,
      usdc(i.amount, 7).replace(/,/g, ""),
      usdc(i.received, 7).replace(/,/g, ""),
      usdc(i.applied, 7).replace(/,/g, ""),
      usdc(i.surplus, 7).replace(/,/g, ""),
      usdc(i.refunded, 7).replace(/,/g, ""),
      i.due ? new Date(i.due * 1000).toISOString().slice(0, 10) : "",
      i.reference,
      invoiceWAddress(net.landfall!, i.id),
    ].join(","),
  );
  const blob = new Blob([[head.join(","), ...lines].join("\n")], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `landfall-invoices-${net.id}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

export function Desk() {
  useEffect(() => void findVarial(), []);
  const { data } = useContract(15000);
  const paid = data ? data.invoices.filter((i) => i.status === "Paid" || i.status === "Overpaid").length : null;
  return (
    <div className="space-y-6">
      {net.id === "mainnet" && net.accounts && !activeAccount() ? <OpenAccountCard /> : null}
      {data && activeAccount() && data.available > 0n ? <ReadyToWithdraw available={data.available} /> : null}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Total held"
          value={data ? usdc(data.balance) : "-"}
          hint="All the digital dollars in this account"
        />
        <Stat label="Yours to withdraw" value={data ? usdc(data.available) : "-"} hint="Money that paid your invoices" />
        <Stat label="Extra from customers" value={data ? usdc(data.held) : "-"} hint="Paid by mistake, ready to send back" />
        <Stat label="Not matched yet" value={data ? usdc(data.unassigned) : "-"} hint="Arrived without an invoice" />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <div className="h-fit overflow-hidden rounded-3xl border border-line bg-white">
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <div>
              <h2 className="text-[16px] font-semibold text-ink">Invoices</h2>
              <p className="text-[12.5px] text-slate">
                <Ticker value={data ? data.nextId - 1 : null} /> issued · <Ticker value={paid} /> paid
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="hidden items-center gap-1.5 rounded-full bg-mist px-3 py-1 text-[12px] text-slate sm:inline-flex">
                <span className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-teal" /> live
              </span>
              <button
                type="button"
                disabled={!data}
                onClick={() => data && exportCsv(data.invoices)}
                className="rounded-full border border-line px-3 py-2 text-[12.5px] font-medium text-ink hover:bg-mist disabled:opacity-50 sm:py-1"
              >
                Download
              </button>
            </div>
          </div>
          <InvoiceTable limit={200} />
          <p className="border-t border-line px-5 py-4 text-[13.5px] text-slate">
            A customer says they paid, but it isn&apos;t here?{" "}
            <Link href={withNetwork("/check")} className="font-medium text-navy-700 hover:underline">
              Check their payment
            </Link>
          </p>
        </div>

        <div className="space-y-6">
          {data ? <CreateInvoice owner={data.owner} /> : null}
          {data ? <SendBack invoices={data.invoices} owner={data.owner} /> : null}
          {data ? <CancelInvoice invoices={data.invoices} owner={data.owner} /> : null}
          {data ? <WithdrawCard owner={data.owner} available={data.available} /> : null}
          {data && net.anchor ? <CashOutCard key={net.landfall} owner={data.owner} available={data.available} /> : null}
          {data ? <StatementCard key={`s:${net.landfall}`} invoices={data.invoices} /> : null}
          {data ? <OperatorCard owner={data.owner} /> : null}
          <div className="overflow-hidden rounded-3xl border border-line bg-white">
            <div className="border-b border-line px-5 py-4">
              <h2 className="text-[16px] font-semibold text-ink">Activity</h2>
              <p className="text-[12.5px] text-slate">Every change, with its transaction</p>
            </div>
            <div className="max-h-[560px] overflow-y-auto">
              <ActivityFeed limit={30} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
