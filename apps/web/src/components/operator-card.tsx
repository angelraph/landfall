"use client";

import { useEffect, useState } from "react";
import { activeNetwork as net } from "@/lib/hooks";
import { readOperator } from "@/lib/stellar";
import { shortAddr } from "@/lib/strkey";
import { connectWallet, signAndSend, type TxStep } from "@/lib/wallet";

const STEP: Record<TxStep, string> = {
  building: "Preparing…",
  signing: "Approve in your wallet…",
  submitting: "Sending…",
  confirming: "Confirming…",
  done: "Done",
};

/** Lets the owner authorise Landfall's relayer to credit W-address payments and issue refunds. */
export function OperatorCard({ owner }: { owner: string }) {
  const [current, setCurrent] = useState<string | null | undefined>(undefined);
  const [step, setStep] = useState<TxStep | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [hash, setHash] = useState<string | null>(null);
  const wanted = net.operator;

  useEffect(() => {
    let alive = true;
    readOperator(net)
      .then((o) => alive && setCurrent(o))
      .catch(() => alive && setMsg("This isn't loading right now. Please reload the page."));
    return () => {
      alive = false;
    };
  }, []);

  async function authorise() {
    setMsg(null);
    try {
      const addr = await connectWallet(net, owner);
      if (addr !== owner) throw new Error(`Switch your wallet to the owner account (${shortAddr(owner, 5, 5)}) and try again.`);
      const { hash: h } = await signAndSend(net, addr, net.landfall!, "set_operator", (b) => [new b.Address(wanted).toScVal()], setStep);
      setHash(h);
      setCurrent(await readOperator(net));
      setStep(null);
    } catch (e) {
      setStep(null);
      setMsg(e instanceof Error ? e.message : String(e));
    }
  }

  const active = current === wanted;
  return (
    <div className="rounded-2xl border border-line bg-white p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-[15px] font-semibold text-ink">Automatic matching</h3>
        <span className={`rounded-full px-2.5 py-1 text-[12px] ${active ? "bg-teal/12 text-[#067a64]" : "bg-mist text-slate"}`}>
          {current === undefined ? "Reading…" : active ? "On" : current ? "Another service" : "Off"}
        </span>
      </div>
      <p className="mt-1 text-[13px] leading-relaxed text-slate">
        Landfall&apos;s service matches payments to invoices and can send extra money back. It can never withdraw, create invoices or change the owner.
      </p>
      <details className="mt-3 text-[12.5px] text-slate">
        <summary className="cursor-pointer font-medium hover:text-ink">Its address</summary>
        <p className="mt-1.5 break-all font-mono text-[11.5px] leading-relaxed">{wanted}</p>
      </details>
      {current !== undefined && !active ? (
        <button
          type="button"
          onClick={authorise}
          disabled={!!step}
          className="mt-4 h-10 w-full rounded-full bg-ink px-4 text-[13.5px] font-medium text-white disabled:opacity-60"
        >
          {step ? STEP[step] : "Turn it on"}
        </button>
      ) : null}
      {hash ? (
        <a href={`${net.explorer}/tx/${hash}`} target="_blank" rel="noreferrer" className="mt-3 block font-mono text-[12px] text-navy-700 hover:underline">
          {hash.slice(0, 10)}… ↗
        </a>
      ) : null}
      {msg ? <p className="mt-3 text-[12.5px] text-rose">{msg}</p> : null}
    </div>
  );
}
