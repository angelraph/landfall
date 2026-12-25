"use client";

import { useEffect, useState } from "react";
import { activeNetwork as net } from "@/lib/hooks";
import { fetchLatestLedger, streamLedgers, type LedgerInfo } from "@/lib/stellar";
import { Ticker, useNow } from "./live";

export function NetworkLive() {
  const [ledgers, setLedgers] = useState<LedgerInfo[]>([]);
  const [rpc, setRpc] = useState<{ ok: boolean; latency: number; ledger: number } | null>(null);
  const now = useNow();

  useEffect(() => {
    let alive = true;
    fetch(`${net.horizon}/ledgers?order=desc&limit=8`)
      .then((r) => r.json())
      .then((j) => {
        if (!alive) return;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const recs = j._embedded.records.map((r: any) => ({
          sequence: Number(r.sequence),
          closedAt: r.closed_at,
          txCount: Number(r.successful_transaction_count),
          opCount: Number(r.operation_count),
          protocol: Number(r.protocol_version),
        }));
        setLedgers(recs);
      })
      .catch(() => fetchLatestLedger(net).then((l) => alive && setLedgers([l])));
    const close = streamLedgers(net, (l) => {
      if (!alive) return;
      setLedgers((prev) => (prev.some((p) => p.sequence === l.sequence) ? prev : [l, ...prev].slice(0, 8)));
    });
    const health = async () => {
      const t0 = performance.now();
      try {
        const r = await fetch(net.rpc, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getHealth" }),
        });
        const j = await r.json();
        if (alive)
          setRpc({ ok: j?.result?.status === "healthy", latency: Math.round(performance.now() - t0), ledger: j?.result?.latestLedger ?? 0 });
      } catch {
        if (alive) setRpc({ ok: false, latency: 0, ledger: 0 });
      }
    };
    health();
    const t = setInterval(health, 10000);
    return () => {
      alive = false;
      close();
      clearInterval(t);
    };
  }, []);

  const top = ledgers[0];
  const age = top && now ? Math.max(0, Math.round((now - new Date(top.closedAt).getTime()) / 1000)) : null;
  const gaps = ledgers
    .slice(0, 6)
    .map((l, i, a) => (i < a.length - 1 ? (new Date(l.closedAt).getTime() - new Date(a[i + 1].closedAt).getTime()) / 1000 : null))
    .filter((x): x is number => x !== null && x > 0);
  const avg = gaps.length ? gaps.reduce((s, x) => s + x, 0) / gaps.length : null;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
      <div className="grid gap-3 sm:grid-cols-2">
        {[
          { l: "Latest ledger", v: <Ticker value={top?.sequence ?? null} />, h: age !== null ? `closed ${age}s ago` : "…" },
          { l: "Average close time", v: avg ? `${avg.toFixed(1)} s` : "-", h: "over the last few ledgers" },
          { l: "Protocol", v: top ? String(top.protocol) : "-", h: "Protocol 30 adds W addresses" },
          {
            l: "Soroban RPC",
            v: rpc ? (rpc.ok ? "Healthy" : "Degraded") : "-",
            h: rpc ? `${rpc.latency} ms round trip` : "checking…",
          },
        ].map((s) => (
          <div key={s.l} className="rounded-2xl border border-line bg-white p-5">
            <p className="text-[12.5px] text-slate">{s.l}</p>
            <p className="mt-2 text-[28px] font-semibold tracking-tight text-ink tabular-nums">{s.v}</p>
            <p className="mt-1 text-[12px] text-slate-light">{s.h}</p>
          </div>
        ))}
      </div>

      <div className="overflow-hidden rounded-3xl bg-navy-950 text-white">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <p className="text-[14px] font-medium">Ledger stream · {net.label}</p>
          <span className="inline-flex items-center gap-1.5 font-mono text-[11.5px] text-teal">
            <span className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-teal" /> live
          </span>
        </div>
        <ol className="font-mono text-[12.5px]">
          {ledgers.map((l, i) => (
            <li
              key={l.sequence}
              className={`grid grid-cols-[1fr_auto_auto] gap-4 border-b border-white/6 px-5 py-3 last:border-0 ${
                i === 0 ? "lf-new bg-teal/[0.06]" : ""
              }`}
            >
              <a
                href={`${net.explorer}/ledger/${l.sequence}`}
                target="_blank"
                rel="noreferrer"
                className="text-white hover:text-teal"
              >
                #{l.sequence.toLocaleString("en-US")}
              </a>
              <span className="text-white/50">{l.txCount} tx</span>
              <span className="text-white/50">{l.opCount} ops</span>
            </li>
          ))}
          {ledgers.length === 0
            ? Array.from({ length: 6 }).map((_, i) => (
                <li key={i} className="border-b border-white/6 px-5 py-3">
                  <div className="h-3 animate-pulse rounded bg-white/8" />
                </li>
              ))
            : null}
        </ol>
        <style>{`.lf-new{animation:lf-new .8s ease-out}@keyframes lf-new{from{background:rgba(18,214,176,.25);transform:translateY(-6px);opacity:.4}to{transform:none;opacity:1}}`}</style>
      </div>
    </div>
  );
}
