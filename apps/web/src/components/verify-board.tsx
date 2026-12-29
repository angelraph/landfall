"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { NETWORKS } from "@/lib/config";
import { CHAINS, CLAIMS, type Check, type Claim } from "@/lib/evidence";
import { hasCode } from "@/lib/depot";
import { readInvoice } from "@/lib/stellar";

type Result = { state: "checking" | "ok" | "fail"; detail?: string; ms?: number };

async function rpc(url: string, method: string, params: unknown[]) {
  const r = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  const j = (await r.json()) as { result?: unknown; error?: { message: string } };
  if (j.error) throw new Error(j.error.message);
  return j.result;
}

/** Public nodes drop a request now and then. Ask again when there was no answer; an answer of "no" is final. */
async function runWithRetry(check: Check) {
  for (let left = 2; ; left--) {
    try {
      return await run(check);
    } catch (e) {
      if (!left) throw e;
      await new Promise((r) => setTimeout(r, 1200));
    }
  }
}

async function run(check: Check): Promise<{ ok: boolean; detail: string }> {
  if (check.kind === "tx") {
    const c = CHAINS[check.chain];
    if (c.horizon) {
      const r = await fetch(`${c.horizon}/transactions/${check.hash}`);
      if (r.status === 404) return { ok: false, detail: `not found on ${c.label}` };
      if (!r.ok) throw new Error(`${c.label} didn't answer`);
      const j = (await r.json()) as { successful: boolean; ledger: number; created_at: string };
      return { ok: j.successful, detail: `${j.successful ? "succeeded" : "failed"} · ledger ${j.ledger.toLocaleString("en-US")} · ${j.created_at.slice(0, 16).replace("T", " ")} UTC` };
    }
    const rc = (await rpc(c.rpc!, "eth_getTransactionReceipt", [check.hash])) as { status?: string; blockNumber?: string } | null;
    if (!rc) return { ok: false, detail: `not found on ${c.label}` };
    return { ok: rc.status === "0x1", detail: `${rc.status === "0x1" ? "succeeded" : "reverted"} · block ${parseInt(rc.blockNumber ?? "0", 16).toLocaleString("en-US")}` };
  }
  if (check.kind === "invoice") {
    const net = NETWORKS[check.network];
    const inv = await readInvoice(check.account ? { ...net, landfall: check.account } : net, check.id);
    return { ok: inv.status === check.status, detail: `status ${inv.status} (read from the contract just now)` };
  }
  const c = CHAINS[check.chain];
  const ok = await hasCode(c.rpc!, check.address);
  return { ok, detail: ok ? `contract code present on ${c.label}` : `no code on ${c.label}` };
}

function link(check: Check): string | null {
  if (check.kind === "tx") return CHAINS[check.chain].explorerTx + check.hash;
  if (check.kind === "code") return CHAINS[check.chain].explorerAddr + check.address;
  return `/receipt?${check.account ? `m=${check.account}&` : ""}id=${check.id}&net=${check.network}`;
}

function chainLabel(check: Check): string {
  if (check.kind === "invoice") return `Stellar ${check.network}`;
  return CHAINS[check.chain].label;
}

function short(check: Check): string {
  if (check.kind === "tx") return `${check.hash.slice(0, 10)}…${check.hash.slice(-6)}`;
  if (check.kind === "code") return `${check.address.slice(0, 10)}…${check.address.slice(-4)}`;
  return `invoice #${check.id}`;
}

export function VerifyBoard() {
  const [results, setResults] = useState<Record<number, Result>>({});
  const [round, setRound] = useState(0);

  const verifyAll = useCallback(() => {
    setResults(Object.fromEntries(CLAIMS.map((_, i) => [i, { state: "checking" } as Result])));
    setRound((r) => r + 1);
    // Small batches keep public RPCs happy.
    const queue = CLAIMS.map((c, i) => [c, i] as [Claim, number]);
    const worker = async () => {
      for (let item = queue.shift(); item; item = queue.shift()) {
        const [c, i] = item;
        const t0 = performance.now();
        try {
          const r = await runWithRetry(c.check);
          setResults((m) => ({ ...m, [i]: { state: r.ok ? "ok" : "fail", detail: r.detail, ms: Math.round(performance.now() - t0) } }));
        } catch (e) {
          setResults((m) => ({ ...m, [i]: { state: "fail", detail: e instanceof Error ? e.message : "check failed", ms: Math.round(performance.now() - t0) } }));
        }
      }
    };
    void Promise.all([worker(), worker(), worker(), worker()]);
  }, []);

  useEffect(() => {
    verifyAll();
  }, [verifyAll]);

  const counts = useMemo(() => {
    const v = Object.values(results);
    return { ok: v.filter((r) => r.state === "ok").length, fail: v.filter((r) => r.state === "fail").length, checking: v.filter((r) => r.state === "checking").length };
  }, [results]);

  const groups = useMemo(() => {
    const g: { name: string; items: [Claim, number][] }[] = [];
    CLAIMS.forEach((c, i) => {
      const last = g[g.length - 1];
      if (last && last.name === c.group) last.items.push([c, i]);
      else g.push({ name: c.group, items: [[c, i]] });
    });
    return g;
  }, []);

  const done = counts.checking === 0 && round > 0;

  return (
    <div>
      <div className="sticky top-16 z-20 -mx-5 border-b border-line bg-white/90 px-5 py-4 backdrop-blur sm:mx-0 sm:rounded-2xl sm:border">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span
              className={`flex h-10 w-10 items-center justify-center rounded-full text-[18px] ${
                !done ? "bg-mist text-slate" : counts.fail ? "bg-rose/10 text-rose" : "bg-teal/15 text-[#067a64]"
              }`}
              aria-hidden
            >
              {!done ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate/40 border-t-navy-700" /> : counts.fail ? "!" : "✓"}
            </span>
            <div>
              <p className="text-[15px] font-semibold text-ink tabular-nums" aria-live="polite">
                {done ? `${counts.ok} of ${CLAIMS.length} claims verified live` : `Checking ${CLAIMS.length - counts.checking} of ${CLAIMS.length}…`}
                {done && counts.fail ? ` · ${counts.fail} need a look` : ""}
              </p>
              <p className="text-[12.5px] text-slate">Read straight from Stellar, Base and Circle&apos;s networks by your browser. No Landfall server involved.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={verifyAll}
            disabled={!done}
            className="h-10 rounded-full bg-ink px-5 text-[13.5px] font-medium text-white transition-colors hover:bg-navy-700 disabled:opacity-50"
          >
            Check again
          </button>
        </div>
        <div className="mt-3 h-1 overflow-hidden rounded-full bg-mist">
          <div
            className={`h-full rounded-full transition-[width] duration-300 ${counts.fail ? "bg-amber" : "bg-teal"}`}
            style={{ width: `${((counts.ok + counts.fail) / CLAIMS.length) * 100}%` }}
          />
        </div>
      </div>

      <div className="mt-8 space-y-10">
        {groups.map((g) => (
          <section key={g.name}>
            <h2 className="text-[13px] font-medium uppercase tracking-[0.14em] text-navy-700">{g.name}</h2>
            <ul className="mt-3 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
              {g.items.map(([c, i]) => {
                const r = results[i] ?? { state: "checking" };
                const href = link(c.check);
                return (
                  <li key={i} className="flex flex-col gap-2 px-4 py-3.5 sm:flex-row sm:items-center sm:gap-4">
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] ${
                        r.state === "ok" ? "bg-teal/15 text-[#067a64]" : r.state === "fail" ? "bg-rose/10 text-rose" : "bg-mist text-slate"
                      }`}
                      aria-label={r.state}
                    >
                      {r.state === "ok" ? "✓" : r.state === "fail" ? "✕" : <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-slate/50" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[14.5px] text-ink">{c.claim}</p>
                      <p className="mt-0.5 text-[12px] text-slate">
                        {chainLabel(c.check)}
                        {r.detail ? ` · ${r.detail}` : ""}
                        {r.ms !== undefined ? ` · ${r.ms} ms` : ""}
                      </p>
                    </div>
                    {href ? (
                      <a
                        href={href}
                        target={href.startsWith("/") ? undefined : "_blank"}
                        rel="noreferrer"
                        className="shrink-0 font-mono text-[12px] text-navy-700 hover:underline"
                      >
                        {short(c.check)} ↗
                      </a>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
