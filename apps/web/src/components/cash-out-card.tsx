"use client";

import { useEffect, useRef, useState } from "react";
import { readCashOut, resumeCashOut, saveCashOut, savedCashOut, sendCashOut, startCashOut, type Quote, type Session } from "@/lib/cashout";
import { activeNetwork as net, refreshContract } from "@/lib/hooks";
import { usdc } from "@/lib/stellar";
import { toStroops } from "@/lib/wallet";

/** What Stellar's test bank partner accepts. */
const MIN = 10_000_000n;
const MAX = 100_000_000n;

type Stage = "idle" | "opening" | "form" | "ready" | "withdrawing" | "paying" | "bank" | "done";
const STEPS = ["Bank details", "Check the amount", "Money sent"];
const at: Record<Stage, number> = { idle: 0, opening: 0, form: 0, ready: 1, withdrawing: 1, paying: 1, bank: 2, done: 3 };

/** Owner-only: turns settled USDC into a bank payment through a Stellar anchor. Testnet: Stellar's public test anchor. */
export function CashOutCard({ owner, available }: { owner: string; available: bigint }) {
  const [amount, setAmount] = useState("1.00");
  const [stage, setStage] = useState<Stage>("idle");
  const [form, setForm] = useState<string | null>(null);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [paid, setPaid] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [unfinished, setUnfinished] = useState(false);
  /** The money has left the business, so this has to be finished, not forgotten. */
  const [moved, setMoved] = useState(false);
  const session = useRef<Session | null>(null);
  const business = net.landfall!;

  // Read after the first render, because the page itself is built without a browser.
  useEffect(() => {
    const t = setTimeout(() => setUnfinished(!!savedCashOut(business)), 0);
    return () => clearTimeout(t);
  }, [business]);

  // Follow the partner while its form is open, and again once it has the money.
  const following = stage === "form" || stage === "bank";
  useEffect(() => {
    if (!following) return;
    let on = true;
    let timer: ReturnType<typeof setTimeout>;
    const look = async () => {
      try {
        const q = await readCashOut(session.current!);
        if (!on) return;
        setQuote(q);
        if (/^(error|expired|refunded|no_market|too_small|too_large)$/.test(q.status)) {
          setError(
            session.current!.cashOut.paid
              ? "The bank partner could not finish this. Its own page says what happens to the money."
              : "The bank partner ended this cash-out. No money has left your business.",
          );
          if (!session.current!.cashOut.paid) saveCashOut(null);
          setStage("idle");
          return;
        }
        if (q.status === "completed") {
          saveCashOut(null);
          setUnfinished(false);
          setStage("done");
          return;
        }
        if (stage === "form" && q.status === "pending_user_transfer_start") return setStage("ready");
      } catch {
        /* the partner missed one question: ask again */
      }
      if (on) timer = setTimeout(look, 2000);
    };
    void look();
    return () => {
      on = false;
      clearTimeout(timer);
    };
  }, [following, stage]);

  async function start() {
    setError(null);
    setQuote(null);
    setPaid(null);
    setMoved(false);
    let popup: Window | null = null;
    try {
      const value = toStroops(amount);
      if (value < MIN || value > MAX) throw new Error("The test bank takes between $1 and $10 at a time.");
      if (value > available) throw new Error(`Only $${usdc(available)} is yours to cash out.`);
      popup = window.open("", "landfall-bank", "width=480,height=760"); // before any waiting, or the browser blocks it
      setStage("opening");
      const s = await startCashOut(net, business, owner, amount);
      session.current = s;
      setForm(s.form);
      if (popup) popup.location.href = s.form;
      setUnfinished(true);
      setStage("form");
    } catch (e) {
      popup?.close();
      setStage("idle");
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  async function carryOn() {
    setError(null);
    const saved = savedCashOut(business);
    if (!saved) return setUnfinished(false);
    setStage("opening");
    try {
      session.current = await resumeCashOut(net, saved);
      setPaid(saved.paid ?? null);
      setMoved(!!saved.withdrawn);
      const q = await readCashOut(session.current);
      setQuote(q);
      if (q.status === "pending_user_transfer_start") return setStage("ready");
      if (saved.paid) return setStage("bank");
      // The form was never sent, so nothing has moved: start again.
      saveCashOut(null);
      setUnfinished(false);
      setStage("idle");
      setError("The bank details were not finished, so nothing was sent. You can start again.");
    } catch (e) {
      setStage("idle");
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  async function send() {
    if (!quote || !session.current) return;
    setError(null);
    try {
      if (!session.current.cashOut.withdrawn && toStroops(quote.send) > available) throw new Error(`Only $${usdc(available)} is yours to cash out. Start again with less.`);
      const c = await sendCashOut(net, session.current, quote, setStage);
      setPaid(c.paid ?? null);
      refreshContract();
      setStage("bank");
    } catch (e) {
      setStage("ready");
      setMoved(!!session.current?.cashOut.withdrawn);
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  function stop() {
    saveCashOut(null);
    setUnfinished(false);
    setStage("idle");
    setQuote(null);
  }

  const working = stage === "withdrawing" || stage === "paying";
  const button = "h-10 w-full rounded-full bg-ink px-4 text-[13.5px] font-medium text-white disabled:opacity-50";
  return (
    <div className="rounded-2xl border border-line bg-white p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-[15px] font-semibold text-ink">Cash out to a bank</h3>
        <span className="rounded-full bg-mist px-2.5 py-1 text-[11.5px] font-medium text-slate">Test bank</span>
      </div>
      <p className="mt-1 text-[13px] leading-relaxed text-slate">
        Stellar&apos;s public test partner plays the bank. Use made-up details: no real account is paid.
      </p>

      {stage === "idle" || stage === "opening" ? null : (
        <ol className="mt-4 flex gap-1.5" aria-label="Progress">
          {STEPS.map((s, i) => (
            <li key={s} className="flex-1" aria-current={at[stage] === i ? "step" : undefined}>
              <span className={`block h-1 rounded-full transition-colors duration-500 ${at[stage] > i ? "bg-teal" : at[stage] === i ? "animate-pulse-dot bg-navy-700" : "bg-line"}`} />
              <span className={`mt-1.5 block text-[11.5px] ${at[stage] >= i ? "text-ink" : "text-slate"}`}>{s}</span>
            </li>
          ))}
        </ol>
      )}

      {(stage === "idle" || stage === "opening") && unfinished ? (
        <div className="mt-4 space-y-2">
          <p className="text-[13px] text-ink">You have a cash-out that isn&apos;t finished.</p>
          <button type="button" onClick={carryOn} disabled={stage === "opening"} className={button}>
            {stage === "opening" ? "Signing in to the bank partner…" : "Continue"}
          </button>
        </div>
      ) : stage === "idle" || stage === "opening" ? (
        <form
          className="mt-4 space-y-2.5"
          onSubmit={(e) => {
            e.preventDefault();
            void start();
          }}
        >
          <input
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))}
            inputMode="decimal"
            aria-label="Amount to cash out in US dollars"
            aria-describedby="cash-out-limits"
            className="h-10 w-full rounded-full border border-line bg-mist px-4 text-[14px] outline-none"
          />
          <button type="submit" disabled={stage === "opening" || available < MIN} className={button}>
            {stage === "opening" ? "Signing in to the bank partner…" : available < MIN ? "Needs at least $1 of paid invoices" : "Enter bank details"}
          </button>
          <p id="cash-out-limits" className="text-[12.5px] text-slate">$1 to $10 at a time, set by the test partner.</p>
        </form>
      ) : null}

      {stage === "form" ? (
        <div className="mt-4 space-y-2.5">
          <p className="text-[13px] leading-relaxed text-ink">
            Fill in the partner&apos;s form in the window that opened. Your bank details go to the partner, never to Landfall.
          </p>
          <a href={form ?? "#"} target="landfall-bank" className="block text-[13px] font-medium text-navy-700 hover:underline">
            Open the form again ↗
          </a>
          <button type="button" onClick={stop} className="text-[13px] font-medium text-slate hover:text-ink">
            Cancel
          </button>
        </div>
      ) : null}

      {(stage === "ready" || working) && quote ? (
        <div className="mt-4 space-y-3">
          <dl className="rounded-xl bg-mist p-3 text-[13px]">
            <div className="flex justify-between">
              <dt className="text-slate">Leaves your business</dt>
              <dd className="tabular-nums text-ink">{quote.send} USDC</dd>
            </div>
            <div className="mt-1.5 flex justify-between font-medium">
              <dt className="text-ink">Reaches the bank</dt>
              <dd className="tabular-nums text-ink">
                {quote.receive} {quote.currency}
              </dd>
            </div>
          </dl>
          <button type="button" onClick={send} disabled={working} className={button}>
            {stage === "withdrawing" ? "Taking it out of your business…" : stage === "paying" ? "Sending it to the partner…" : "Send to the bank"}
          </button>
          {working || moved ? null : (
            <button type="button" onClick={stop} className="w-full text-[13px] font-medium text-slate hover:text-ink">
              Cancel
            </button>
          )}
        </div>
      ) : null}

      {stage === "bank" ? <p className="mt-4 text-[13px] text-ink">The partner has the money and is paying the bank…</p> : null}
      {stage === "done" && quote ? (
        <div className="mt-4 space-y-2">
          <p className="text-[14px] font-medium text-ink">
            {quote.receive} {quote.currency} paid out by the test bank.
          </p>
          <button type="button" onClick={() => setStage("idle")} className="text-[13px] font-medium text-navy-700 hover:underline">
            Cash out again
          </button>
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="mt-3 text-[12.5px] text-rose">
          {error}
        </p>
      ) : null}
      {paid ? (
        <a href={`${net.explorer}/tx/${paid}`} target="_blank" rel="noreferrer" className="mt-2 block text-[12.5px] font-medium text-navy-700 hover:underline">
          Payment to the partner ↗
        </a>
      ) : null}
    </div>
  );
}
