"use client";

import { useState } from "react";
import { activeNetwork as net, refreshContract } from "@/lib/hooks";
import { usdc } from "@/lib/stellar";
import { shortAddr } from "@/lib/strkey";
import { acceptUsdc, connectWallet, signAndSend, toStroops, type TxStep } from "@/lib/wallet";

/** Owner-only: moves settled USDC from the contract to the owner's own wallet. */
export function WithdrawCard({ owner, available }: { owner: string; available: bigint }) {
  const [amount, setAmount] = useState("");
  const [dest, setDest] = useState("");
  const [step, setStep] = useState<TxStep | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [hash, setHash] = useState<string | null>(null);
  const busy = !!step && step !== "done";

  async function withdraw() {
    setMsg(null);
    setHash(null);
    try {
      const value = toStroops(amount);
      if (value <= 0n) throw new Error("Enter an amount above zero.");
      if (value > available) throw new Error(`Only ${usdc(available, 7)} USDC is available to withdraw.`);
      const addr = await connectWallet(net, owner);
      if (addr !== owner) throw new Error(`Switch your wallet to the owner account (${shortAddr(owner, 5, 5)}) and try again.`);
      const to = dest.trim() || owner;
      if (!/^[GCMW][A-Z2-7]{55,}$/.test(to)) throw new Error("That is not a Stellar address. It starts with G or C.");
      setStep("building");
      if (to === owner) await acceptUsdc(net, addr);
      const { hash: h } = await signAndSend(
        net,
        addr,
        net.landfall!,
        "withdraw",
        (b) => [new b.Address(to).toScVal(), b.nativeToScVal(value, { type: "i128" })],
        setStep,
      );
      setHash(h);
      setAmount("");
      refreshContract();
      setMsg(`Sent to ${shortAddr(to, 5, 5)}. The balance above updates in a few seconds.`);
    } catch (e) {
      setStep(null);
      setMsg(e instanceof Error ? e.message : String(e));
    }
  }

  return (
    <div id="withdraw" className="rounded-2xl border border-line bg-white p-4 sm:p-5">
      <h3 className="text-[15px] font-semibold text-ink">Withdraw</h3>
      <p className="mt-1 text-[13px] leading-relaxed text-slate">
        Moves your money to your own wallet. Only you can do this. Extra money from customers stays put until you send it back.
      </p>
      <div className="mt-4 flex gap-2">
        <input
          id="withdraw-amount"
          value={amount}
          onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))}
          inputMode="decimal"
          aria-label="Amount to withdraw in USDC"
          placeholder="Amount in USDC"
          className="h-10 min-w-0 flex-1 rounded-full border border-line bg-mist px-4 text-[14px] outline-none"
        />
        <button
          type="button"
          onClick={() => setAmount(usdc(available, 7).replace(/,/g, ""))}
          disabled={available === 0n}
          className="h-10 rounded-full border border-line px-4 text-[13px] font-medium text-ink hover:bg-mist disabled:opacity-50"
        >
          Max
        </button>
      </div>
      <input
        value={dest}
        onChange={(e) => setDest(e.target.value)}
        aria-label="Stellar address to send to"
        placeholder={`To my own account, ${shortAddr(owner, 4, 4)}`}
        className="mt-2 h-10 w-full rounded-full border border-line bg-mist px-4 text-[13px] outline-none"
      />
      <button
        type="button"
        onClick={withdraw}
        disabled={busy || available === 0n}
        className="mt-2.5 h-10 w-full rounded-full bg-ink px-4 text-[13.5px] font-medium text-white disabled:opacity-50"
      >
        {busy ? "Working…" : available === 0n ? "Nothing to withdraw yet" : "Withdraw"}
      </button>
      {msg ? (
        <p className="mt-3 text-[12.5px] text-slate" role="status">
          {msg}
        </p>
      ) : null}
      {hash ? (
        <a href={`${net.explorer}/tx/${hash}`} target="_blank" rel="noreferrer" className="mt-1 block font-mono text-[12px] text-navy-700 hover:underline">
          {hash.slice(0, 10)}… ↗
        </a>
      ) : null}
    </div>
  );
}
