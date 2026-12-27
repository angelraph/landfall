"use client";

import { useEffect, useState } from "react";
import { lookUpWallet, openWithWallet, type WalletAccount } from "@/lib/business";
import { REAL_MONEY } from "@/lib/config";
import { activeNetwork as net } from "@/lib/hooks";
import { shortAddr } from "@/lib/strkey";
import { WALLET, WALLET_URL, findWallet } from "@/lib/wallet";
import { useOpenBusiness } from "./network-gate";

const xlm = (stroops: bigint) => (Math.ceil(Number(stroops) / 1e5) / 100).toFixed(2);

/** Open a live account with the visitor's own Stellar wallet, or go back to the one it already has. */
export function OpenAccountCard() {
  const show = useOpenBusiness();
  const [name, setName] = useState("");
  const [found, setFound] = useState<WalletAccount | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => void findWallet(), []);

  async function run(label: string, work: () => Promise<void>) {
    setErr(null);
    setBusy(label);
    try {
      await work();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }
  const connect = () =>
    run("Checking your wallet…", async () => {
      const w = await lookUpWallet(net);
      if (w.opened) show((await openWithWallet(net, "", w)).account);
      else setFound(w);
    });
  const open = () =>
    run("Approve in your wallet…", async () => {
      show((await openWithWallet(net, name, found!)).account);
    });

  return (
    <section aria-labelledby="open-account" className="rounded-3xl border border-teal/40 bg-teal/8 p-5 sm:p-7">
      <h2 id="open-account" className="text-[20px] font-semibold tracking-tight text-ink">
        Take real payments in your own account
      </h2>
      <p className="mt-2 max-w-2xl text-[14px] leading-relaxed text-slate">
        Your account belongs to your Stellar wallet, and only that wallet can take money out. You pay Stellar&apos;s network once to open it.
        We add nothing on top. Below is Landfall&apos;s own account, to look around.
      </p>
      {found ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void open();
          }}
          className="mt-5 max-w-md"
        >
          <label className="text-[13px] font-medium text-ink">
            Your business name
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              maxLength={60}
              placeholder="Ada Design Studio"
              className="mt-1.5 h-11 w-full rounded-full border border-line bg-white px-4 text-[14px] text-ink outline-none focus:border-navy-700"
            />
          </label>
          <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-[13.5px]">
            <dt className="text-slate">Owner</dt>
            <dd className="text-right font-mono text-[12.5px] text-ink">{shortAddr(found.owner, 6, 6)}</dd>
            <dt className="text-slate">Cost to open, at most</dt>
            <dd className="text-right font-medium tabular-nums text-ink">{xlm(found.cost)} XLM</dd>
          </dl>
          <button disabled={!!busy} className="mt-5 h-11 w-full rounded-full bg-teal px-6 text-[14.5px] font-semibold text-navy-900 hover:bg-[#3fe3c3] disabled:opacity-60 sm:w-auto">
            {busy ?? "Open my account"}
          </button>
        </form>
      ) : (
        <button
          type="button"
          onClick={connect}
          disabled={!!busy}
          className="mt-5 h-11 w-full rounded-full bg-teal px-6 text-[14.5px] font-semibold text-navy-900 hover:bg-[#3fe3c3] disabled:opacity-60 sm:w-auto"
        >
          {busy ?? "Continue with my Stellar wallet"}
        </button>
      )}
      {err ? (
        <p role="alert" className="mt-3 max-w-xl text-[13px] text-rose">
          {err}
        </p>
      ) : (
        <p className="mt-3 max-w-xl text-[12.5px] leading-relaxed text-slate">
          Works with{" "}
          <a href={WALLET_URL} target="_blank" rel="noreferrer" className="text-navy-700 underline">
            {WALLET}
          </a>{" "}
          on a computer. Already opened one? The same button takes you to it. For now, invoices can be from ${REAL_MONEY.min} to
          ${REAL_MONEY.max}, because our independent security review isn&apos;t done yet.
        </p>
      )}
    </section>
  );
}
