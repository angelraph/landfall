"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { activeNetwork as net, useQueryParam, withNetwork } from "@/lib/hooks";
import { readInvoice, usdc, type InvoiceView } from "@/lib/stellar";
import { invoiceWAddress } from "@/lib/strkey";
import { connectFreighter, invokeWithFreighter, toStroops, type TxStep } from "@/lib/wallet";
import { contractBytes32, encodeHook } from "@/lib/cctp";
import { SOURCE_CHAINS } from "@/lib/config";
import { depotAddress, evmUsdcBalance, isEvmAddress } from "@/lib/depot";
import { Check, StatusPill } from "./ui";

type Tab = "w" | "base" | "wallet" | "cctp";

function Copy({ text, label = "Copy" }: { text: string; label?: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        navigator.clipboard?.writeText(text).then(() => {
          setOk(true);
          setTimeout(() => setOk(false), 1400);
        });
      }}
      className="shrink-0 rounded-full border border-line bg-white px-3.5 py-2 text-[12px] font-medium text-ink hover:bg-mist sm:py-1"
    >
      {ok ? "Copied" : label}
    </button>
  );
}

function Qr({ value }: { value: string }) {
  const [svg, setSvg] = useState<string>("");
  useEffect(() => {
    let alive = true;
    import("qrcode").then((q) =>
      q
        .toString(value, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#0A1F44", light: "#ffffff" } })
        .then((s) => alive && setSvg(s)),
    );
    return () => {
      alive = false;
    };
  }, [value]);
  return (
    <div
      className="aspect-square w-full max-w-[180px] rounded-xl bg-white p-3 ring-1 ring-line [&_svg]:h-full [&_svg]:w-full"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

const STEP_LABEL: Record<TxStep, string> = {
  building: "Simulating the call…",
  signing: "Confirm in Freighter…",
  submitting: "Submitting to Stellar…",
  confirming: "Waiting for the ledger…",
  done: "Settled",
};

export function PayPanel() {
  const q = useQueryParam("id");
  const [idInput, setIdInput] = useState("");
  /** The invoice a W-address transfer was just sent to. */
  const [sentW, setSentW] = useState<number | null>(null);
  const [id, setId] = useState<number | null>(null);
  const [inv, setInv] = useState<InvoiceView | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<Tab>("w");

  const [addr, setAddr] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [step, setStep] = useState<TxStep | null>(null);
  const [txErr, setTxErr] = useState<string | null>(null);
  const [txHash, setTxHash] = useState<string | null>(null);

  const [chain, setChain] = useState<number>(6);
  const [refundTo, setRefundTo] = useState("");
  const [depot, setDepot] = useState<string | null>(null);
  const [depotBals, setDepotBals] = useState<Record<string, bigint | null>>({});
  const [depotErr, setDepotErr] = useState<string | null>(null);
  const liveChains = net.depot ? net.depot.chains.filter((c) => c.live) : [];

  useEffect(() => {
    if (tab !== "base" || !id || !net.depot) return;
    const d = net.depot;
    const chains = d.chains.filter((c) => c.live);
    let live = true;
    let timer: ReturnType<typeof setInterval> | undefined;
    setDepot(null);
    setDepotBals({});
    setDepotErr(null);
    if (refundTo && !isEvmAddress(refundTo) || chains.length === 0) return;
    // The factory has one address everywhere, so any live chain gives the deposit address for all of them.
    depotAddress(chains[0], d.factory, id, refundTo)
      .then(async (a) => {
        if (!live) return;
        setDepot(a);
        const poll = () =>
          Promise.all(
            chains.map((c) =>
              evmUsdcBalance(c, a)
                .then((b) => live && setDepotBals((m) => ({ ...m, [c.name]: b })))
                .catch(() => {}),
            ),
          );
        await poll();
        timer = setInterval(poll, 8000);
      })
      .catch(() => live && setDepotErr(`Could not reach ${chains[0].name}. Try again in a moment.`));
    return () => {
      live = false;
      if (timer) clearInterval(timer);
    };
  }, [tab, id, refundTo]);

  useEffect(() => {
    if (q === undefined) return;
    const n = q ? Number(q) : 2;
    if (Number.isInteger(n) && n > 0) {
      setId(n);
      setIdInput(String(n));
    }
  }, [q]);

  const load = useCallback(async (n: number) => {
    setLoading(true);
    setErr(null);
    try {
      const v = await readInvoice(net, n);
      setInv(v);
      const due = v.amount - v.applied;
      setAmount(due > 0n ? usdc(due, 2).replace(/,/g, "") : "");
    } catch {
      setInv(null);
      setErr(`Invoice #${n} was not found on ${net.label.toLowerCase()}.`);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (id) load(id);
  }, [id, load]);

  const w = id ? invoiceWAddress(net.landfall!, id) : "";
  const due = inv ? inv.amount - inv.applied : 0n;
  const payable = inv && (inv.status === "Open" || inv.status === "Partial");
  const sep7 = inv
    ? `web+stellar:pay?destination=${w}&amount=${usdc(due > 0n ? due : 0n, 7).replace(/,/g, "")}&asset_code=USDC&asset_issuer=${net.usdcIssuer}&network_passphrase=${encodeURIComponent(net.passphrase)}`
    : "";

  async function payWithWallet() {
    if (!id) return;
    setTxErr(null);
    setTxHash(null);
    try {
      const from = addr ?? (await connectFreighter(net));
      setAddr(from);
      const stroops = toStroops(amount);
      if (stroops <= 0n) throw new Error("Enter an amount above zero.");
      const hash = await invokeWithFreighter(
        net,
        from,
        net.landfall!,
        "pay",
        (b) => [
          new b.Address(from).toScVal(),
          b.nativeToScVal(id, { type: "u64" }),
          b.nativeToScVal(stroops, { type: "i128" }),
        ],
        setStep,
      );
      setTxHash(hash);
      load(id);
    } catch (e) {
      setStep(null);
      setTxErr(e instanceof Error ? e.message : String(e));
    }
  }

  // The W transfer has landed but the invoice isn't credited yet: block a second payment and watch for the credit.
  const crediting = sentW !== null && sentW === id && !!payable;
  useEffect(() => {
    if (!crediting || !id) return;
    const t = setInterval(() => {
      readInvoice(net, id)
        .then(setInv)
        .catch(() => {});
    }, 4000);
    return () => clearInterval(t);
  }, [crediting, id]);

  /** A plain USDC transfer to the W address: no Landfall call, so the invoice updates once it is attributed. */
  async function sendToW() {
    if (!id) return;
    setTxErr(null);
    setTxHash(null);
    try {
      const from = addr ?? (await connectFreighter(net));
      setAddr(from);
      const hash = await invokeWithFreighter(
        net,
        from,
        net.usdc,
        "transfer",
        (b) => [new b.Address(from).toScVal(), new b.Address(w).toScVal(), b.nativeToScVal(due, { type: "i128" })],
        setStep,
      );
      setTxHash(hash);
      setSentW(id);
    } catch (e) {
      setStep(null);
      setTxErr(e instanceof Error ? e.message : String(e));
    }
  }

  const txStatus = (
    <>
      {step ? (
        <div className="mt-5 flex items-center gap-3 rounded-2xl border border-line p-4 text-[14px] text-ink">
          {step === "done" && !crediting ? (
            <span className="grid h-6 w-6 place-items-center rounded-full bg-teal text-navy-900">
              <Check className="h-3.5 w-3.5" />
            </span>
          ) : (
            <span className="h-5 w-5 animate-spin rounded-full border-2 border-line border-t-teal" />
          )}
          {crediting ? "Payment sent. Crediting the invoice…" : STEP_LABEL[step]}
          {txHash ? (
            <a
              className="ml-auto font-mono text-[12px] text-navy-700 hover:underline"
              href={`${net.explorer}/tx/${txHash}`}
              target="_blank"
              rel="noreferrer"
            >
              {txHash.slice(0, 10)}… ↗
            </a>
          ) : null}
        </div>
      ) : null}
      {txErr ? <p className="mt-4 text-[13.5px] text-rose">{txErr}</p> : null}
    </>
  );

  let hook = "";
  try {
    hook = id ? encodeHook(id, /^0x[0-9a-fA-F]{40}$/.test(refundTo) ? { domain: chain, evmAddress: refundTo } : undefined) : "";
  } catch {
    hook = "";
  }
  const recipient = contractBytes32(net.landfall!);

  return (
    <div className="grid gap-6 lg:grid-cols-[380px_1fr] [&>*]:min-w-0">
      {/* Invoice summary */}
      <aside className="h-fit rounded-3xl border border-line bg-white p-6 lg:sticky lg:top-24">
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const n = Number(idInput);
            if (Number.isInteger(n) && n > 0) {
              if (n !== id && (!step || step === "done")) {
                setStep(null);
                setTxHash(null);
                setTxErr(null);
              }
              setId(n);
              window.history.replaceState(null, "", withNetwork(`/pay?id=${n}`));
            }
          }}
        >
          <label className="sr-only" htmlFor="inv">
            Invoice number
          </label>
          <input
            id="inv"
            inputMode="numeric"
            value={idInput}
            onChange={(e) => setIdInput(e.target.value.replace(/\D/g, ""))}
            placeholder="Invoice #"
            className="h-10 min-w-0 flex-1 rounded-full border border-line bg-mist px-4 font-mono text-[14px] text-ink outline-none focus:border-navy-700"
          />
          <button className="h-10 rounded-full bg-ink px-4 text-[13.5px] font-medium text-white">Load</button>
        </form>

        <div className="mt-6 min-h-[190px]">
          {loading && !inv ? (
            <div className="space-y-3">
              <div className="h-4 w-24 animate-pulse rounded bg-line" />
              <div className="h-9 w-40 animate-pulse rounded bg-line" />
              <div className="h-2 w-full animate-pulse rounded bg-line" />
            </div>
          ) : err ? (
            <p className="text-[14px] text-rose">{err}</p>
          ) : inv ? (
            <>
              <div className="flex items-center justify-between">
                <span className="font-mono text-[13px] text-slate">Invoice #{String(inv.id).padStart(4, "0")}</span>
                <StatusPill status={inv.status} />
              </div>
              <p className="mt-4 text-[13px] text-slate">Amount due</p>
              <p className="mt-1 text-[36px] font-semibold tracking-tight text-ink tabular-nums">
                {usdc(due > 0n ? due : 0n)} <span className="text-[16px] font-medium text-slate">USDC</span>
              </p>
              <div className="mt-4 h-2 overflow-hidden rounded-full bg-line">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-cyan to-teal transition-[width] duration-700"
                  style={{ width: `${inv.amount > 0n ? Number((inv.applied * 1000n) / inv.amount) / 10 : 0}%` }}
                />
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-y-2 text-[13px]">
                <dt className="text-slate">Invoice total</dt>
                <dd className="text-right tabular-nums text-ink">{usdc(inv.amount)}</dd>
                <dt className="text-slate">Received</dt>
                <dd className="text-right tabular-nums text-ink">{usdc(inv.received)}</dd>
                {inv.surplus > 0n ? (
                  <>
                    <dt className="text-slate">Surplus held</dt>
                    <dd className="text-right tabular-nums text-ink">{usdc(inv.surplus)}</dd>
                  </>
                ) : null}
                <dt className="text-slate">Due date</dt>
                <dd className="text-right text-ink">
                  {inv.due ? new Date(inv.due * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—"}
                </dd>
              </dl>
              <Link href={withNetwork(`/receipt?id=${inv.id}`)} className="mt-5 inline-block text-[13px] font-medium text-navy-700 hover:underline">
                View receipt and on-chain history →
              </Link>
            </>
          ) : null}
        </div>
      </aside>

      {/* Methods */}
      <section className="rounded-3xl border border-line bg-white">
        <div className="flex gap-1 overflow-x-auto border-b border-line p-2" role="tablist">
          {(
            [
              ["w", "Stellar wallet or exchange"],
              ...(liveChains.length ? ([["base", liveChains.length > 1 ? "Send from any EVM chain" : `Send on ${liveChains[0].short}`]] as [Tab, string][]) : []),
              ["wallet", "Connect Freighter"],
              ["cctp", "From another chain"],
            ] as [Tab, string][]
          ).map(([k, l]) => (
            <button
              key={k}
              role="tab"
              aria-selected={tab === k}
              onClick={() => setTab(k)}
              className={`whitespace-nowrap rounded-full px-4 py-2 text-[13.5px] font-medium transition-colors ${
                tab === k ? "bg-ink text-white" : "text-slate hover:bg-mist hover:text-ink"
              }`}
            >
              {l}
            </button>
          ))}
        </div>

        <div className="p-6 sm:p-8">
          {!payable && inv ? (
            <div className="mb-6 flex items-center gap-2 rounded-2xl bg-teal/10 px-4 py-3 text-[14px] text-[#067a64]">
              <Check /> This invoice is {inv.status.toLowerCase()}. New payments to it are held as surplus for refund.
            </div>
          ) : null}

          {tab === "w" && id ? (
            <div className="grid gap-8 md:grid-cols-[1fr_auto]">
              <div>
                <h2 className="text-[20px] font-semibold tracking-tight text-ink">Send USDC to this invoice&apos;s own address</h2>
                <p className="mt-2 text-[14.5px] leading-relaxed text-slate">
                  This W address is the Landfall contract with the invoice number built in (CAP-84). Any wallet or exchange that supports
                  Protocol 30 can send to it. No memo is needed, and the transfer cannot be confused with another invoice.
                </p>
                <div className="mt-5 rounded-2xl bg-mist p-4">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[12px] text-slate">Pay-in address · {net.label}</span>
                    <Copy text={w} />
                  </div>
                  <p className="mt-2 break-all font-mono text-[13px] leading-relaxed text-ink">{w}</p>
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-2xl border border-line p-4">
                    <p className="text-[12px] text-slate">Asset</p>
                    <p className="mt-1 text-[14px] font-medium text-ink">USDC (Circle)</p>
                  </div>
                  <div className="rounded-2xl border border-line p-4">
                    <p className="text-[12px] text-slate">Memo</p>
                    <p className="mt-1 text-[14px] font-medium text-ink">None needed</p>
                  </div>
                </div>
                <div className="mt-5 flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={sendToW}
                    disabled={!payable || crediting || (!!step && step !== "done")}
                    className="h-11 rounded-full bg-teal px-5 text-[14px] font-semibold text-navy-900 transition-colors hover:bg-[#3fe3c3] disabled:opacity-60"
                  >
                    {crediting ? "Payment sent" : payable ? `Send ${usdc(due, 2)} USDC with Freighter` : "Nothing due"}
                  </button>
                  <a
                    href={sep7}
                    className="inline-flex h-11 items-center rounded-full border border-line px-5 text-[14px] font-medium text-ink hover:bg-mist"
                  >
                    Open in a SEP-7 wallet
                  </a>
                </div>
                {txStatus}
                <p className="mt-4 text-[12.5px] leading-relaxed text-slate">
                  The USDC transfer event carries <code className="font-mono">to_muxed_id</code>, the invoice number. The invoice&apos;s
                  operator reads it and calls <code className="font-mono">attribute</code>, which credits each transfer exactly once. The Landfall relayer does this automatically, usually within seconds.
                </p>
              </div>
              <div className="flex flex-col items-center gap-2 md:pt-12">
                <Qr value={w} />
                <span className="text-[11.5px] text-slate">Scan to copy the address</span>
              </div>
            </div>
          ) : null}

          {tab === "base" && id && net.depot && liveChains.length ? (
            <div className="grid gap-8 md:grid-cols-[1fr_auto]">
              <div>
                <h2 className="text-[20px] font-semibold tracking-tight text-ink">One address. Send USDC from any chain listed. That&apos;s all.</h2>
                <p className="mt-2 text-[14.5px] leading-relaxed text-slate">
                  This address belongs to invoice #{id} alone, and it is <strong className="font-medium text-ink">the same address on every chain below</strong>.
                  Send USDC to it from any wallet or exchange as an ordinary transfer: no bridge, no contract call, no Stellar account. The
                  Landfall relayer (or anyone) then moves it through Circle CCTP to the invoice on Stellar, usually within a minute.
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {net.depot.chains.map((c) => (
                    <span
                      key={c.name}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12.5px] ${
                        c.live ? "border-teal/40 bg-teal/10 text-[#067a64]" : "border-line bg-mist text-slate"
                      }`}
                      title={c.live ? `Live on ${c.name}` : `Factory not yet deployed on ${c.name}`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${c.live ? "bg-teal" : "bg-slate/50"}`} />
                      {c.name}
                      {c.live ? (
                        <span className="tabular-nums text-ink/80">
                          · {depotBals[c.name] === undefined || depotBals[c.name] === null ? "…" : (Number(depotBals[c.name]) / 1e6).toFixed(2)} USDC
                        </span>
                      ) : (
                        <span>· soon</span>
                      )}
                    </span>
                  ))}
                </div>
                <label className="mt-5 block">
                  <span className="text-[12.5px] font-medium text-ink">Your EVM address, for refunds (optional)</span>
                  <input
                    value={refundTo}
                    onChange={(e) => setRefundTo(e.target.value.trim())}
                    placeholder="0x…"
                    className="mt-2 h-11 w-full rounded-full border border-line bg-mist px-4 font-mono text-[13px] text-ink outline-none"
                  />
                  {refundTo && !isEvmAddress(refundTo) ? (
                    <span className="mt-1 block text-[12px] text-rose">That is not a valid 0x address.</span>
                  ) : (
                    <span className="mt-1 block text-[12px] text-slate">
                      With it, any overpayment goes back to you on the chain it came from, and you can recover funds yourself before they are
                      moved. It gives you a different deposit address.
                    </span>
                  )}
                </label>
                <div className="mt-4 rounded-2xl bg-mist p-4">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[12px] text-slate">Deposit address · USDC only · {liveChains.map((c) => c.short).join(", ")}</span>
                    {depot ? <Copy text={depot} /> : null}
                  </div>
                  <p className="mt-2 break-all font-mono text-[13px] leading-relaxed text-ink">
                    {depot ?? depotErr ?? (refundTo && !isEvmAddress(refundTo) ? "—" : "Reading from the factory…")}
                  </p>
                  {depot ? (
                    <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-slate">
                      {liveChains.map((c) => (
                        <a key={c.name} href={`${c.explorer}/address/${depot}`} target="_blank" rel="noreferrer" className="text-navy-700 hover:underline">
                          View on {c.short} explorer
                        </a>
                      ))}
                    </p>
                  ) : null}
                </div>
                <p className="mt-4 text-[12.5px] leading-relaxed text-slate">
                  Circle&apos;s fast-transfer fee (about 0.013%) comes out of the amount, so send slightly more than{" "}
                  {inv ? usdc(due > 0n ? due : 0n, 2) : "the amount due"} USDC; any extra is held as refundable surplus. The address comes from an
                  immutable, ownerless factory at{" "}
                  <a href={`${liveChains[0].explorer}/address/${net.depot.factory}`} target="_blank" rel="noreferrer" className="font-mono text-navy-700 hover:underline">
                    {net.depot.factory.slice(0, 10)}…
                  </a>{" "}
                  (the same on every chain) and can only send to Landfall for this invoice.
                </p>
              </div>
              <div className="flex flex-col items-center gap-2 md:pt-12">
                {depot ? <Qr value={depot} /> : <div className="h-[168px] w-[168px] rounded-2xl bg-mist" />}
                <span className="text-[11.5px] text-slate">Scan to copy the address</span>
              </div>
            </div>
          ) : null}

          {tab === "wallet" ? (
            <div className="max-w-xl">
              <h2 className="text-[20px] font-semibold tracking-tight text-ink">Pay with one signature</h2>
              <p className="mt-2 text-[14.5px] leading-relaxed text-slate">
                Freighter signs a call to the contract&apos;s <code className="font-mono text-[13px]">pay</code> function. USDC moves
                from your account to Landfall and the invoice updates in the same transaction.
              </p>
              <label className="mt-6 block text-[12.5px] font-medium text-ink" htmlFor="amt">
                Amount (USDC)
              </label>
              <div className="mt-2 flex gap-2">
                <input
                  id="amt"
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))}
                  className="h-12 min-w-0 flex-1 rounded-full border border-line bg-mist px-5 text-[16px] tabular-nums text-ink outline-none focus:border-navy-700"
                />
                <button
                  type="button"
                  disabled={!!step && step !== "done"}
                  onClick={payWithWallet}
                  className="h-12 rounded-full bg-teal px-6 text-[14.5px] font-semibold text-navy-900 transition-colors hover:bg-[#3fe3c3] disabled:opacity-60"
                >
                  {addr ? "Pay" : "Connect & pay"}
                </button>
              </div>
              {addr ? <p className="mt-2 font-mono text-[12px] text-slate">From {addr.slice(0, 6)}…{addr.slice(-6)}</p> : null}
              {txStatus}
              <p className="mt-6 text-[12.5px] leading-relaxed text-slate">
                {net.id === "mainnet"
                  ? "This payment uses live USDC. Your Freighter account needs a USDC trustline."
                  : "You need testnet USDC and a USDC trustline in Freighter. Circle's faucet at faucet.circle.com gives free testnet USDC."}
              </p>
            </div>
          ) : null}

          {tab === "cctp" && id ? (
            <div>
              <h2 className="text-[20px] font-semibold tracking-tight text-ink">Pay from Base, Ethereum, Arbitrum and more</h2>
              <p className="mt-2 max-w-2xl text-[14.5px] leading-relaxed text-slate">
                Burn USDC with Circle CCTP v2 <code className="font-mono text-[13px]">depositForBurnWithHook</code> on your chain. Landfall is
                both the mint recipient and the destination caller, so only the Landfall contract can complete the transfer, and it credits
                this invoice in the same step. Anyone can submit the attested message to <code className="font-mono text-[13px]">settle_cctp</code>; the Landfall relayer does it automatically once Circle attests, usually within a minute.
              </p>
              <div className="mt-6 grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="text-[12.5px] font-medium text-ink">Your chain</span>
                  <select
                    value={chain}
                    onChange={(e) => setChain(Number(e.target.value))}
                    className="mt-2 h-11 w-full rounded-full border border-line bg-mist px-4 text-[14px] text-ink outline-none"
                  >
                    {SOURCE_CHAINS.filter((c) => c.name !== "Solana").map((c) => (
                      <option key={c.domain} value={c.domain}>
                        {c.name} (domain {c.domain})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="text-[12.5px] font-medium text-ink">Refund address on that chain (optional)</span>
                  <input
                    value={refundTo}
                    onChange={(e) => setRefundTo(e.target.value.trim())}
                    placeholder="0x…"
                    className="mt-2 h-11 w-full rounded-full border border-line bg-mist px-4 font-mono text-[13px] text-ink outline-none"
                  />
                </label>
              </div>
              <div className="mt-6 overflow-hidden rounded-2xl border border-line">
                {[
                  ["destinationDomain", String(net.cctp.domain)],
                  ["mintRecipient", recipient],
                  ["destinationCaller", recipient],
                  ["burnToken", "USDC on your chain"],
                  ["hookData", hook],
                ].map(([k, v]) => (
                  <div key={k} className="flex flex-col gap-1 border-b border-line px-4 py-3 last:border-0 sm:flex-row sm:items-center sm:gap-4">
                    <span className="w-40 shrink-0 font-mono text-[12px] text-slate">{k}</span>
                    <span className="min-w-0 flex-1 break-all font-mono text-[12px] text-ink">{v}</span>
                    {v.startsWith("0x") ? <Copy text={v} /> : null}
                  </div>
                ))}
              </div>
              <p className="mt-4 text-[12.5px] leading-relaxed text-slate">
                Amounts must be whole multiples of 0.000001 USDC. If you add a refund address, any overpayment can be sent back to it on
                your chain. Prefer not to call a contract? Use the <button type="button" onClick={() => setTab("base")} className="text-navy-700 hover:underline">deposit address</button> tab.
              </p>
            </div>
          ) : null}
        </div>
      </section>
    </div>
  );
}
