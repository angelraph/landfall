"use client";

import Link from "next/link";
import { activeAccount, activeNetwork as net, useContract, withNetwork } from "@/lib/hooks";
import { invoiceLink, wordsFor } from "@/lib/invoice-link";
import { usdc, type InvoiceView } from "@/lib/stellar";
import { invoiceWAddress, shortAddr } from "@/lib/strkey";
import { StatusPill } from "./ui";

function dueLabel(due: number) {
  if (!due) return "-";
  return new Date(due * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function Row({ inv, dark }: { inv: InvoiceView; dark: boolean }) {
  const pct = inv.amount > 0n ? Number((inv.applied * 1000n) / inv.amount) / 10 : 0;
  const muted = dark ? "text-white/50" : "text-slate";
  const strong = dark ? "text-white" : "text-ink";
  const words = wordsFor(net.landfall!, inv.id);
  const to = (page: "/pay" | "/receipt") => (words ? invoiceLink(page, net, activeAccount(), inv.id, words) : withNetwork(`${page}?id=${inv.id}`));
  return (
    <tr className={`group border-t ${dark ? "border-white/8 hover:bg-white/[0.03]" : "border-line hover:bg-mist/70"}`}>
      <td className="py-3.5 pl-4 pr-3 sm:pl-5">
        <Link href={to("/receipt")} className={`font-mono text-[12.5px] ${strong} hover:underline`}>
          #{String(inv.id).padStart(4, "0")}
        </Link>
        {words ? <span className={`mt-0.5 block max-w-[160px] truncate text-[12.5px] ${muted}`}>{words.what}</span> : null}
      </td>
      <td className="px-3 py-3.5">
        <StatusPill status={inv.status} />
      </td>
      <td className={`px-3 py-3.5 text-right text-[13.5px] tabular-nums ${strong}`}>{usdc(inv.amount)}</td>
      <td className="hidden px-3 py-3.5 sm:table-cell">
        <div className="flex items-center gap-2.5">
          <div className={`h-1.5 w-20 overflow-hidden rounded-full ${dark ? "bg-white/10" : "bg-line"}`}>
            <div className="h-full rounded-full bg-gradient-to-r from-cyan to-teal" style={{ width: `${pct}%` }} />
          </div>
          <span className={`text-[12px] tabular-nums ${muted}`}>{usdc(inv.received)}</span>
        </div>
      </td>
      <td className={`hidden px-3 py-3.5 font-mono text-[12px] md:table-cell ${muted}`}>
        {shortAddr(invoiceWAddress(net.landfall!, inv.id), 6, 6)}
      </td>
      <td className={`hidden px-3 py-3.5 text-[12.5px] lg:table-cell ${muted}`}>{dueLabel(inv.due)}</td>
      <td className="py-3.5 pl-3 pr-4 text-right sm:pr-5">
        <Link
          href={inv.status === "Open" || inv.status === "Partial" ? to("/pay") : to("/receipt")}
          className={`text-[12.5px] font-medium ${dark ? "text-teal" : "text-navy-700"} opacity-80 hover:opacity-100`}
        >
          {inv.status === "Open" || inv.status === "Partial" ? "Pay" : "Receipt"} →
        </Link>
      </td>
    </tr>
  );
}

export function InvoiceTable({ dark = false, limit = 12 }: { dark?: boolean; limit?: number }) {
  const { data, error, loading } = useContract(20000);
  const muted = dark ? "text-white/45" : "text-slate";
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[330px] text-left">
        <thead>
          <tr className={`text-[11.5px] font-medium uppercase tracking-wider ${muted}`}>
            <th className="py-2.5 pl-4 pr-3 font-medium sm:pl-5">Invoice</th>
            <th className="px-3 py-2.5 font-medium">Status</th>
            <th className="px-3 py-2.5 text-right font-medium">Amount</th>
            <th className="hidden px-3 py-2.5 font-medium sm:table-cell">Received</th>
            <th className="hidden px-3 py-2.5 font-medium md:table-cell">Pay-in address</th>
            <th className="hidden px-3 py-2.5 font-medium lg:table-cell">Due</th>
            <th className="py-2.5 pl-3 pr-4 sm:pr-5" />
          </tr>
        </thead>
        <tbody>
          {loading && !data
            ? Array.from({ length: 3 }).map((_, i) => (
                <tr key={i} className={`border-t ${dark ? "border-white/8" : "border-line"}`}>
                  <td colSpan={7} className="px-5 py-4">
                    <div className={`h-3 w-full animate-pulse rounded ${dark ? "bg-white/8" : "bg-line"}`} />
                  </td>
                </tr>
              ))
            : data?.invoices.slice(0, limit).map((inv) => <Row key={inv.id} inv={inv} dark={dark} />)}
          {data && data.invoices.length === 0 ? (
            <tr>
              <td colSpan={7} className={`px-5 py-8 text-center text-[13px] ${muted}`}>
                No invoices yet on this network.
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
      {error && !data ? (
        <p className={`px-5 py-4 text-[13px] ${muted}`}>Could not reach Stellar RPC right now ({error}). Retrying…</p>
      ) : null}
    </div>
  );
}
