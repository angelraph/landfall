"use client";

import Link from "next/link";
import { useEvents, activeNetwork as net, withNetwork } from "@/lib/hooks";
import { statusWords } from "./ui";
import { eventLabel, usdc, type ContractEvent } from "@/lib/stellar";

function amountOf(e: ContractEvent): string | null {
  const v = (e.data.amount ?? e.data.minted) as bigint | number | undefined;
  if (v === undefined || v === null) return null;
  try {
    return usdc(BigInt(v));
  } catch {
    return null;
  }
}

function idOf(e: ContractEvent): string | null {
  const v = e.data.id ?? e.data.invoice;
  if (v === undefined || v === null) return null;
  return String(v);
}

const DOT: Record<string, string> = {
  invoice_created: "bg-navy-700",
  payment_credited: "bg-teal",
  cctp_settled: "bg-cyan",
  surplus_refunded: "bg-amber",
  withdrawn: "bg-slate",
  invoice_voided: "bg-rose",
};

export function ActivityFeed({ filterId, limit = 20 }: { filterId?: number; limit?: number }) {
  const { data, loading, error } = useEvents(100);
  const items = (data ?? [])
    .filter((e) => (filterId ? idOf(e) === String(filterId) : true))
    .slice(0, limit);
  return (
    <div>
      {loading && !data ? (
        <div className="space-y-3 p-5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-10 animate-pulse rounded-xl bg-line/70" />
          ))}
        </div>
      ) : null}
      {error && !data ? <p className="p-5 text-[13px] text-slate">The history isn&apos;t loading right now.</p> : null}
      {data && items.length === 0 ? <p className="p-5 text-[13px] text-slate">Nothing has happened here yet.</p> : null}
      <ol className="relative">
        {items.map((e) => {
          const amt = amountOf(e);
          const id = idOf(e);
          const src = e.data.source ? String(Array.isArray(e.data.source) ? e.data.source[0] : e.data.source) : null;
          const status = e.data.status ? String(Array.isArray(e.data.status) ? e.data.status[0] : e.data.status) : null;
          return (
            <li key={e.id} className="flex gap-3.5 border-t border-line px-5 py-3.5 first:border-t-0">
              <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${DOT[e.name] ?? "bg-slate-light"}`} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <p className="text-[14px] font-medium text-ink">
                    {eventLabel(e.name)}
                    {id && !filterId ? (
                      <Link href={withNetwork(`/receipt?id=${id}`)} className="ml-1.5 font-mono text-[12.5px] font-normal text-navy-700 hover:underline">
                        #{id.padStart(4, "0")}
                      </Link>
                    ) : null}
                  </p>
                  {amt ? <span className="text-[13.5px] tabular-nums text-ink">${amt}</span> : null}
                </div>
                <p className="mt-0.5 flex flex-wrap gap-x-2 text-[12px] text-slate">
                  {src ? <span>{src === "Attributed" ? "Sent to the invoice's address" : src === "Cctp" ? "From another network" : src === "Direct" ? "From a Stellar wallet" : src}</span> : null}
                  {status ? <span>→ {statusWords(status)}</span> : null}
                  <span>{new Date(e.closedAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}</span>
                  <a
                    href={`${net.explorer}/tx/${e.txHash}`}
                    target="_blank"
                    rel="noreferrer"
                    className="font-mono text-navy-700 hover:underline"
                  >
                    {e.txHash.slice(0, 8)}… ↗
                  </a>
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
