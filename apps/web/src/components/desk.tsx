"use client";

import { useState } from "react";
import { useContract, activeNetwork as net } from "@/lib/hooks";
import { usdc } from "@/lib/stellar";
import { invoiceWAddress, shortAddr } from "@/lib/strkey";
import { connectFreighter, invokeWithFreighter, toStroops, type TxStep } from "@/lib/wallet";
import { InvoiceTable } from "./invoice-table";
import { ActivityFeed } from "./activity-feed";
import { OperatorCard } from "./operator-card";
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

async function sha256Hex(s: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, "0")).join("");
}

function CreateInvoice({ owner, onDone }: { owner: string; onDone: () => void }) {
  const [addr, setAddr] = useState<string | null>(null);
  const [amount, setAmount] = useState("100");
  const [ref, setRef] = useState("");
  const [due, setDue] = useState("");
  const [step, setStep] = useState<TxStep | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  async function connect() {
    setMsg(null);
    try {
      setAddr(await connectFreighter(net));
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    }
  }

  async function create() {
    if (!addr) return;
    setMsg(null);
    try {
      const amt = toStroops(amount);
      const refHex = await sha256Hex(ref || `invoice-${Date.now()}`);
      const dueTs = due ? Math.floor(new Date(due).getTime() / 1000) : 0;
      const hash = await invokeWithFreighter(
        net,
        addr,
        net.landfall!,
        "create_invoice",
        (b) => [
          b.nativeToScVal(amt, { type: "i128" }),
          b.nativeToScVal(dueTs, { type: "u64" }),
          b.xdr.ScVal.scvBytes(Uint8Array.from(refHex.match(/../g)!.map((h) => parseInt(h, 16)))),
        ],
        setStep,
      );
      setMsg(`Invoice created · ${hash.slice(0, 10)}…`);
      onDone();
    } catch (e) {
      setStep(null);
      setMsg(e instanceof Error ? e.message : String(e));
    }
  }

  const isOwner = addr === owner;
  return (
    <div className="rounded-2xl border border-line bg-white p-4 sm:p-5">
      <h3 className="text-[15px] font-semibold text-ink">Create an invoice</h3>
      <p className="mt-1 text-[13px] leading-relaxed text-slate">
        Only the contract owner can issue invoices. Connect the owner wallet in Freighter.
      </p>
      {!addr ? (
        <button onClick={connect} className="mt-4 h-10 rounded-full bg-ink px-4 text-[13.5px] font-medium text-white">
          Connect owner wallet
        </button>
      ) : !isOwner ? (
        <p className="mt-4 rounded-xl bg-mist p-3 text-[12.5px] text-slate">
          Connected {shortAddr(addr, 5, 5)} is not the owner ({shortAddr(owner, 5, 5)}). You can still pay invoices from the Pay page.
        </p>
      ) : (
        <div className="mt-4 grid gap-2.5">
          <input
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))}
            placeholder="Amount in USDC"
            className="h-10 rounded-full border border-line bg-mist px-4 text-[14px] outline-none"
          />
          <input
            value={ref}
            onChange={(e) => setRef(e.target.value)}
            placeholder="Your reference (hashed on-chain)"
            className="h-10 rounded-full border border-line bg-mist px-4 text-[14px] outline-none"
          />
          <input
            type="date"
            value={due}
            onChange={(e) => setDue(e.target.value)}
            className="h-10 rounded-full border border-line bg-mist px-4 text-[14px] outline-none"
          />
          <button
            onClick={create}
            disabled={!!step && step !== "done"}
            className="h-10 rounded-full bg-teal text-[13.5px] font-semibold text-navy-900 disabled:opacity-60"
          >
            {step && step !== "done" ? "Working…" : "Create invoice"}
          </button>
        </div>
      )}
      {msg ? <p className="mt-3 text-[12.5px] text-slate">{msg}</p> : null}
    </div>
  );
}

function exportCsv(rows: import("@/lib/stellar").InvoiceView[]) {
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
  const { data } = useContract(15000);
  const paid = data ? data.invoices.filter((i) => i.status === "Paid" || i.status === "Overpaid").length : null;
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="USDC in contract"
          value={data ? usdc(data.balance) : "—"}
          hint="Live SAC balance of the Landfall contract"
        />
        <Stat label="Available to withdraw" value={data ? usdc(data.available) : "—"} hint="Applied to invoices, owner-withdrawable" />
        <Stat label="Surplus held" value={data ? usdc(data.held) : "—"} hint="Overpayments reserved for refunds" />
        <Stat label="Unassigned" value={data ? usdc(data.unassigned) : "—"} hint="Received but not yet matched to an invoice" />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <div className="overflow-hidden rounded-3xl border border-line bg-white">
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <div>
              <h2 className="text-[16px] font-semibold text-ink">Invoices</h2>
              <p className="text-[12.5px] text-slate">
                <Ticker value={data ? data.nextId - 1 : null} /> issued · <Ticker value={paid} /> paid
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="hidden items-center gap-1.5 rounded-full bg-mist px-3 py-1 font-mono text-[11.5px] text-slate sm:inline-flex">
                <span className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-teal" /> live · ledger {data?.ledger.toLocaleString("en-US") ?? "…"}
              </span>
              <button
                type="button"
                disabled={!data}
                onClick={() => data && exportCsv(data.invoices)}
                className="rounded-full border border-line px-3 py-2 text-[12.5px] font-medium text-ink hover:bg-mist disabled:opacity-50 sm:py-1"
              >
                Export CSV
              </button>
            </div>
          </div>
          <InvoiceTable limit={50} />
        </div>

        <div className="space-y-6">
          {data ? <CreateInvoice owner={data.owner} onDone={() => {}} /> : null}
          {data ? <WithdrawCard owner={data.owner} available={data.available} /> : null}
          {data ? <OperatorCard owner={data.owner} /> : null}
          <div className="overflow-hidden rounded-3xl border border-line bg-white">
            <div className="border-b border-line px-5 py-4">
              <h2 className="text-[16px] font-semibold text-ink">Activity</h2>
              <p className="text-[12.5px] text-slate">Contract events from Stellar RPC</p>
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
