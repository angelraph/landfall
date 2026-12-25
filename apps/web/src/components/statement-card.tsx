"use client";

import { useState } from "react";
import { businessFor } from "@/lib/business";
import { activeNetwork as net } from "@/lib/hooks";
import { wordsFor } from "@/lib/invoice-link";
import { MAX_LINES, statementLink } from "@/lib/statement";
import { usdc, type InvoiceView } from "@/lib/stellar";
import { ShareLink } from "./share-link";

/** Choose paid invoices and get one link that proves them. Shown once something has been paid. */
export function StatementCard({ invoices }: { invoices: InvoiceView[] }) {
  const paid = invoices.filter((i) => i.applied > 0n);
  const [open, setOpen] = useState(false);
  const [off, setOff] = useState<number[]>([]);
  const [describe, setDescribe] = useState(true);
  if (!paid.length) return null;

  const chosen = paid.filter((i) => !off.includes(i.id)).slice(0, MAX_LINES);
  const words = (id: number) => wordsFor(net.landfall!, id);
  const name = businessFor(net.landfall)?.name ?? chosen.map((i) => words(i.id)?.from).find(Boolean) ?? "";
  const link =
    open && chosen.length
      ? window.location.origin + statementLink({ net: net.id, account: net.landfall!, name, items: chosen.map((i) => ({ id: i.id, words: describe ? words(i.id) : null })) })
      : "";

  return (
    <div className="rounded-2xl border border-line bg-white p-4 sm:p-5">
      <h3 className="text-[15px] font-semibold text-ink">Proof of income</h3>
      <p className="mt-1 text-[13px] leading-relaxed text-slate">One link that shows a landlord, bank or embassy what you were paid. They can check it themselves.</p>
      {!open ? (
        <button type="button" onClick={() => setOpen(true)} className="mt-3 h-10 rounded-full border border-line px-4 text-[13.5px] font-medium text-ink hover:bg-mist">
          Choose invoices
        </button>
      ) : (
        <>
          <ul className="mt-3 max-h-56 space-y-0.5 overflow-y-auto">
            {paid.map((i) => (
              <li key={i.id}>
                <label className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 text-[13.5px] text-ink hover:bg-mist">
                  <input
                    type="checkbox"
                    checked={!off.includes(i.id)}
                    onChange={(e) => setOff((o) => (e.target.checked ? o.filter((x) => x !== i.id) : [...o, i.id]))}
                    className="h-4 w-4 accent-[#0a1f44]"
                  />
                  <span className="min-w-0 flex-1 truncate">{words(i.id)?.what ?? `Invoice ${i.id}`}</span>
                  <span className="tabular-nums text-slate">${usdc(i.applied)}</span>
                </label>
              </li>
            ))}
          </ul>
          <label className="mt-2 flex cursor-pointer items-center gap-3 border-t border-line px-2 pt-3 text-[13.5px] text-ink">
            <input type="checkbox" checked={describe} onChange={(e) => setDescribe(e.target.checked)} className="h-4 w-4 accent-[#0a1f44]" />
            Show what each invoice was for
          </label>
          {link ? (
            <div className="mt-4 border-t border-line pt-4">
              <p className="mb-2.5 text-[13.5px] text-ink">
                {chosen.length} {chosen.length === 1 ? "invoice" : "invoices"}, <strong className="font-semibold">${usdc(chosen.reduce((t, i) => t + i.applied, 0n))}</strong>
              </p>
              <ShareLink link={link} subject="My proof of income" message={`Here is what I was paid through Landfall. You can check every amount yourself: ${link}`} />
              <a href={link} target="_blank" rel="noreferrer" className="mt-3 inline-block text-[13px] font-medium text-navy-700 hover:underline">
                See what they will see ↗
              </a>
            </div>
          ) : (
            <p className="mt-3 text-[13px] text-slate">Tick at least one invoice.</p>
          )}
        </>
      )}
    </div>
  );
}
