"use client";

import { useEffect, useState } from "react";
import { useContract, useLedger, activeNetwork as net } from "@/lib/hooks";
import { usdc } from "@/lib/stellar";

/** Number that rolls to its new value (Stripe-style live counter). */
export function Ticker({ value, className = "" }: { value: number | null; className?: string }) {
  const [shown, setShown] = useState<number | null>(value);
  useEffect(() => {
    if (value === null) return;
    if (shown === null) {
      setShown(value);
      return;
    }
    const from = shown;
    const to = value;
    if (from === to) return;
    const t0 = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const u = Math.min(1, (now - t0) / 700);
      const e = 1 - Math.pow(1 - u, 3);
      setShown(Math.round(from + (to - from) * e));
      if (u < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <span className={`tabular-nums ${className}`}>{shown === null ? "—" : shown.toLocaleString("en-US")}</span>
  );
}

function ago(iso: string | undefined, now: number) {
  if (!iso || !now) return "";
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  return s < 60 ? `${s}s ago` : `${Math.round(s / 60)}m ago`;
}

export function useNow(ms = 1000) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

/** Hero strip: live ledger + live contract figures. */
export function LiveStrip({ dark = true }: { dark?: boolean }) {
  const { ledger } = useLedger();
  const c = useContract(25000);
  const now = useNow();
  const invoices = c.data ? c.data.nextId - 1 : null;
  const settled = c.data
    ? c.data.invoices.reduce((s, i) => s + i.applied, 0n)
    : null;
  const paidCount = c.data ? c.data.invoices.filter((i) => i.status === "Paid" || i.status === "Overpaid").length : null;
  const label = dark ? "text-white/45" : "text-slate";
  const val = dark ? "text-white" : "text-ink";
  return (
    <div
      className={`flex flex-wrap items-center gap-x-6 gap-y-2 font-mono text-[12px] ${dark ? "text-white/70" : "text-slate"}`}
    >
      <span className="inline-flex items-center gap-2">
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-teal opacity-60" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-teal" />
        </span>
        <span className={label}>Stellar {net.label.toLowerCase()} ledger</span>
        <Ticker value={ledger?.sequence ?? null} className={val} />
        <span className={label}>{ledger ? ago(ledger.closedAt, now) : ""}</span>
      </span>
      <span className="inline-flex items-center gap-2">
        <span className={label}>Invoices on Landfall</span>
        <Ticker value={invoices} className={val} />
      </span>
      <span className="inline-flex items-center gap-2">
        <span className={label}>Paid</span>
        <Ticker value={paidCount} className={val} />
      </span>
      <span className="inline-flex items-center gap-2">
        <span className={label}>USDC settled</span>
        <span className={`${val} tabular-nums`}>{settled === null ? "—" : usdc(settled)}</span>
      </span>
    </div>
  );
}
