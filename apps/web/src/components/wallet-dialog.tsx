"use client";

import { useEffect, useRef, useState } from "react";
import type { NetworkConfig } from "@/lib/config";
import { shortAddr } from "@/lib/strkey";
import { appNetwork, findVarial, insideVarialApp, lobstrAppLink, onPhone, onWalletRequest, phoneApp, reasonOf, varialAppLink, walletsHere, type Wallet, type WalletRequest } from "@/lib/wallets";

const CLOSED = "You closed the request, so nothing was sent.";
const pill = "inline-flex h-11 items-center justify-center rounded-full px-5 text-[14px] font-semibold";

/** One place to choose a Stellar wallet and to approve with it. Opened by lib/wallet.ts, from any page. */
export function WalletDialog() {
  const box = useRef<HTMLDialogElement>(null);
  /** Goes up with every request and every cancel, so a late answer from an earlier one is ignored. */
  const turn = useRef(0);
  const [req, setReq] = useState<WalletRequest | null>(null);
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [ready, setReady] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<Wallet | null>(null);
  const [code, setCode] = useState<{ uri: string; svg: string; net: NetworkConfig } | null>(null);
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(
    () =>
      onWalletRequest((r) => {
        turn.current++;
        setReq(r);
        setErr(null);
        setBusy(null);
        setCode(null);
        const list = r.kind === "choose" ? walletsHere() : [r.wallet];
        setWallets(list);
        for (const w of list) {
          void (w.prepare?.() ?? Promise.resolve()).then(
            () => setReady((s) => new Set(s).add(w.id)),
            () => {},
          );
        }
        if (list.some((w) => w.id === "varial")) void findVarial();
        if (!box.current?.open) box.current?.showModal();
        // A phone app gets its request straight away. Only wallets with their own window need the tap.
        if (r.kind === "approve" && !r.wallet.opensWindow) void approve(r);
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const finish = () => {
    turn.current++;
    setReq(null);
    box.current?.close();
  };
  function cancel() {
    const r = req;
    finish();
    r?.reject(new Error(CLOSED));
  }

  async function choose(w: Wallet) {
    if (req?.kind !== "choose") return;
    const mine = ++turn.current;
    setErr(null);
    setCode(null);
    setBusy(w);
    try {
      const address = await w.connect(req.net, (uri) => {
        void import("uqr").then(({ renderSVG }) => mine === turn.current && setCode({ uri, svg: renderSVG(uri, { border: 1 }), net: req.net }));
      });
      if (mine !== turn.current) return;
      if (!/^G[A-Z2-7]{55}$/.test(address ?? "")) throw new Error("The wallet didn't share a Stellar address. Try again.");
      finish();
      req.resolve({ wallet: w, address });
    } catch (e) {
      if (mine !== turn.current) return;
      setErr(reasonOf(e));
      setBusy(null);
      setCode(null);
    }
  }

  async function approve(r: WalletRequest) {
    if (r.kind !== "approve") return;
    const mine = ++turn.current;
    setErr(null);
    setBusy(r.wallet);
    try {
      const xdr = await r.go();
      if (mine !== turn.current) return;
      finish();
      r.resolve(xdr);
    } catch (e) {
      if (mine !== turn.current) return;
      setErr(reasonOf(e));
      setBusy(null);
    }
  }

  const title = req?.kind === "approve" ? `Approve in ${req.wallet.id === "phone" ? "your wallet app" : req.wallet.name}` : code ? "Connect your wallet app" : "Choose your Stellar wallet";
  return (
    <dialog
      ref={box}
      aria-labelledby="wallet-title"
      onCancel={(e) => {
        e.preventDefault();
        cancel();
      }}
      className="m-auto w-[min(440px,calc(100vw-32px))] rounded-3xl border border-line bg-white p-5 text-ink shadow-2xl backdrop:bg-navy-900/60 sm:p-7"
    >
      <div className="flex items-start justify-between gap-4">
        <h2 id="wallet-title" className="text-[20px] font-semibold tracking-tight">
          {title}
        </h2>
        <button type="button" onClick={cancel} aria-label="Close" className="-mr-1 -mt-1 grid h-9 w-9 shrink-0 place-items-center rounded-full text-[20px] leading-none text-slate hover:bg-mist">
          ×
        </button>
      </div>

      {req?.kind === "choose" && !code ? (
        <>
          <p className="mt-2 text-[13.5px] leading-relaxed text-slate">
            {req.expected
              ? `Use the wallet that holds ${shortAddr(req.expected, 5, 5)}, the owner of this account.`
              : "Landfall sees your address and nothing else. You approve every step in your own wallet."}
          </p>
          <ul className="mt-4 grid gap-2">
            {wallets.map((w) => {
              const waiting = busy?.id === w.id;
              return (
                <li key={w.id}>
                  <button
                    type="button"
                    disabled={!!busy || !ready.has(w.id)}
                    onClick={() => void choose(w)}
                    className="flex w-full items-center gap-3 rounded-2xl border border-line p-3 text-left hover:border-navy-700/40 hover:bg-mist disabled:opacity-60"
                  >
                    <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-navy-900 text-[15px] font-semibold text-teal">
                      {w.id === "phone" ? "▯" : w.name[0]}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[14.5px] font-semibold">{w.name}</span>
                      <span className="block text-[12.5px] text-slate">{waiting ? "Waiting for the wallet…" : w.note}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {!wallets.length ? (
            <p className="mt-4 rounded-2xl bg-mist p-4 text-[13.5px] leading-relaxed">
              {insideVarialApp()
                ? "This page can't connect inside a wallet app's own browser yet. Open it in Chrome or Safari instead."
                : "No wallet can connect here yet."}
            </p>
          ) : (
            <p className="mt-4 text-[12.5px] leading-relaxed text-slate">
              No wallet yet? Set one up first at{" "}
              {(onPhone() ? ["xbull", "albedo"] : ["varial", "xbull"]).flatMap((id, i) => {
                const w = wallets.find((x) => x.id === id);
                return w
                  ? [
                      i ? " or " : "",
                      <a key={id} href={w.url} target="_blank" rel="noreferrer" className="text-navy-700 underline">
                        {new URL(w.url).host}
                      </a>,
                    ]
                  : [];
              })}
              , then come back. It needs a little XLM for Stellar&apos;s fees.
            </p>
          )}
        </>
      ) : null}

      {code ? (
        <div className="mt-3">
          {onPhone() ? (
            <>
              <ol className="grid list-decimal gap-1.5 pl-5 text-[13.5px] leading-relaxed text-slate">
                <li>In your wallet app&apos;s settings, choose {appNetwork(code.net)}.</li>
                <li>Tap the button below, unlock the app, and approve.</li>
                <li>Come back to this page.</li>
              </ol>
              <div className="mt-4 grid gap-2">
                <a href={varialAppLink(code.uri)} className={`${pill} bg-teal text-navy-900 hover:bg-[#3fe3c3]`}>
                  Open Varial
                </a>
                {code.net.id === "mainnet" ? (
                  <a href={lobstrAppLink(code.uri)} className={`${pill} border border-line hover:bg-mist`}>
                    Open LOBSTR
                  </a>
                ) : null}
              </div>
            </>
          ) : (
            <>
              <p className="text-[13.5px] leading-relaxed text-slate">{code.net.id === "mainnet" ? "In Varial or LOBSTR on your phone, open the scanner and scan this code. Varial must be on Main Net." : "In Varial on your phone, switch to Test Net in settings, then open the scanner and scan this code."}</p>
              {/* The picture is made on this page from the connection code. */}
              <div className="mx-auto mt-4 w-56 rounded-2xl border border-line p-2" role="img" aria-label="Connection code" dangerouslySetInnerHTML={{ __html: code.svg }} />
            </>
          )}
          <button
            type="button"
            onClick={() =>
              void navigator.clipboard?.writeText(code.uri).then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              })
            }
            className="mt-3 w-full text-center text-[13px] font-medium text-navy-700 hover:underline"
          >
            {copied ? "Copied" : "Copy the code to paste into the app"}
          </button>
        </div>
      ) : null}

      {req?.kind === "approve" ? (
        <>
          <p className="mt-2 text-[13.5px] leading-relaxed text-slate">
            {req.wallet.id === "phone"
              ? "We sent the request to your phone. Open the app, check it, and approve. Then come back to this page."
              : "Your wallet opens in its own window. Check the request there and approve it."}
          </p>
          <div className="mt-5 grid gap-2">
            {req.wallet.id === "phone" && onPhone() ? (
              <a href={phoneApp().link} className={`${pill} bg-teal text-navy-900 hover:bg-[#3fe3c3]`}>
                Open {phoneApp().name}
              </a>
            ) : null}
            {req.wallet.opensWindow || err ? (
              <button type="button" disabled={!!busy || !ready.has(req.wallet.id)} onClick={() => void approve(req)} className={`${pill} bg-teal text-navy-900 hover:bg-[#3fe3c3] disabled:opacity-60`}>
                {busy ? "Waiting for the wallet…" : err ? "Try again" : `Open ${req.wallet.name}`}
              </button>
            ) : null}
          </div>
        </>
      ) : null}

      {err ? (
        <p role="alert" className="mt-4 rounded-2xl bg-rose/10 px-4 py-3 text-[13px] leading-relaxed text-[#a52c40]">
          {err}
        </p>
      ) : null}
    </dialog>
  );
}
