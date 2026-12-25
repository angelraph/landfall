"use client";

import { useEffect, useState } from "react";
import { ATTEMPTS, attempt, prepare, type Attempt, type Outcome } from "@/lib/challenge";
import { NETWORKS } from "@/lib/config";
import { usdc } from "@/lib/stellar";
import { Check } from "./ui";

const net = NETWORKS.mainnet;
type Result = { state: "running" } | { state: "failed"; text: string } | ({ state: "done" } & Outcome);

function Row({ a, result, onRun, busy }: { a: Attempt; result?: Result; onRun: () => void; busy: boolean }) {
  const done = result?.state === "done" ? result : null;
  // The attacks should be refused; the honest request should be allowed.
  const good = done ? done.refused !== Boolean(a.honest) : false;
  return (
    <li className="px-5 py-5 sm:px-7">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-6">
        <div className="min-w-0 flex-1">
          <p className="text-[12.5px] text-slate">{a.who}</p>
          <h3 className="mt-0.5 text-[17px] font-semibold text-ink">{a.title}</h3>
          <p className="mt-1 text-[14.5px] leading-relaxed text-slate">{a.detail}</p>
        </div>
        <button
          type="button"
          onClick={onRun}
          disabled={busy}
          aria-label={`Try: ${a.title}`}
          className="h-10 shrink-0 self-start rounded-full border border-line px-5 text-[14px] font-medium text-ink hover:bg-mist disabled:opacity-50 sm:self-center"
        >
          {result?.state === "running" ? "Asking…" : result ? "Try again" : "Try it"}
        </button>
      </div>
      <div aria-live="polite">
        {done ? (
          <div className={`mt-3 rounded-2xl p-4 ${good ? "bg-teal/10" : "bg-amber/12"}`}>
            <p className="flex items-start gap-2.5 text-[14.5px] font-medium text-ink">
              {good ? <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#078a71]" /> : null}
              <span>
                {done.refused ? "Refused. " : ""}
                {done.reason}
              </span>
            </p>
            <p className="mt-1.5 break-words font-mono text-[11.5px] leading-relaxed text-slate">
              {done.method}() → {done.raw}
            </p>
          </div>
        ) : null}
        {result?.state === "failed" ? <p className="mt-3 text-[13.5px] text-rose">This one couldn&apos;t be checked: {result.text}</p> : null}
      </div>
    </li>
  );
}

export function Challenge() {
  const [available, setAvailable] = useState<bigint | null>(null);
  const [offline, setOffline] = useState(false);
  const [results, setResults] = useState<Record<string, Result>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    prepare()
      .then((c) => setAvailable(c.available))
      .catch(() => setOffline(true));
  }, []);

  async function run(list: Attempt[]) {
    setBusy(true);
    for (const a of list) {
      setResults((r) => ({ ...r, [a.key]: { state: "running" } }));
      const next: Result = await attempt(a).then(
        (o) => ({ state: "done" as const, ...o }),
        (e) => ({ state: "failed" as const, text: e instanceof Error ? e.message : String(e) }),
      );
      setResults((r) => ({ ...r, [a.key]: next }));
    }
    setBusy(false);
  }

  const attacks = ATTEMPTS.filter((a) => !a.honest);
  const refused = attacks.filter((a) => {
    const r = results[a.key];
    return r?.state === "done" && r.refused;
  }).length;

  return (
    <div>
      <div className="rounded-3xl bg-navy-950 p-6 text-white sm:p-9">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[14px] text-white/60">Real money in this account right now</p>
            <p className="mt-1 text-[44px] font-semibold leading-none tracking-tight tabular-nums sm:text-[56px]">
              {available === null ? (offline ? "Not available" : "…") : `$${usdc(available)}`}
            </p>
            <p className="mt-3 text-[13.5px] text-white/60">
              Digital dollars (USDC) on Stellar&apos;s main network.{" "}
              <a href={`${net.explorer}/contract/${net.landfall}`} target="_blank" rel="noreferrer" className="text-teal hover:underline">
                See the account ↗
              </a>
            </p>
          </div>
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => run(ATTEMPTS)}
              disabled={busy}
              className="h-12 w-full rounded-full bg-teal px-7 text-[15px] font-semibold text-navy-900 hover:bg-[#3fe3c3] disabled:opacity-60 sm:w-auto"
            >
              {busy ? "Trying…" : `Try all ${ATTEMPTS.length}`}
            </button>
            <p className="mt-2 text-center text-[13px] text-white/60" aria-live="polite">
              {refused ? `${refused} of ${attacks.length} attacks refused` : "No wallet needed"}
            </p>
          </div>
        </div>
      </div>

      <ol className="mt-6 divide-y divide-line overflow-hidden rounded-3xl border border-line bg-white">
        {ATTEMPTS.map((a) => (
          <Row key={a.key} a={a} result={results[a.key]} busy={busy} onRun={() => run([a])} />
        ))}
      </ol>
    </div>
  );
}
