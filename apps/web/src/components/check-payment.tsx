"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { businessFor } from "@/lib/business";
import { checkPayment, type Verdict } from "@/lib/check";
import { NETWORKS, type NetworkConfig } from "@/lib/config";
import { activeAccount, activeNetwork as net, withNetwork } from "@/lib/hooks";
import { Check } from "./ui";

/** Real transactions. The fake one is a worthless token named USDC that we made and sent to one of our own test invoices. */
const EXAMPLES: { label: string; code: string; net: NetworkConfig }[] = [
  { label: "A real payment", code: "0xc094333a4db4a970a7b0e6e8e969440017c3658cd4e44d16d27b0fd6ed10ab74", net: NETWORKS.mainnet },
  { label: "Fake dollars", code: "0x57d3acb9bd770d6989305fe4b96b859475e03e7acd611530ce4298112a26fbd6", net: NETWORKS.testnet },
  { label: "Paid to someone else", code: "0xa55cb33d515076350d05f61694dec8e5f45f86af8bceb8dc54d70971fa6bb9a7", net: NETWORKS.mainnet },
  { label: "A made-up code", code: "0x5f3c1e8b9a7d2460c4e1b8f7a3d596e2c08b4f1a6d7e3925b0c8a4f1e6d3b7a9", net: NETWORKS.mainnet },
];

const LOOK = {
  good: "border-teal/40 bg-teal/10",
  wait: "border-amber/40 bg-amber/10",
  bad: "border-rose/35 bg-rose/8",
};

export function CheckPayment() {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [verdict, setVerdict] = useState<(Verdict & { example: boolean }) | null>(null);
  const [name, setName] = useState("Landfall's own demo account");

  useEffect(() => setName(activeAccount() ? (businessFor(net.landfall)?.name ?? "this business") : "Landfall's own demo account"), []);

  async function run(code: string, on?: NetworkConfig) {
    setBusy(true);
    setVerdict(null);
    try {
      setVerdict({ ...(await checkPayment(code, on ?? net)), example: Boolean(on) });
    } catch {
      setVerdict({ tone: "wait", title: "We can't tell yet", text: "Stellar's public nodes didn't answer. Try again in a moment.", facts: [], example: Boolean(on) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void run(text);
        }}
        className="rounded-3xl border border-line bg-white p-5 shadow-[0_30px_80px_-50px_rgba(10,31,68,0.4)] sm:p-8"
      >
        <label className="block text-[15px] font-semibold text-ink" htmlFor="code">
          Paste what your customer sent you
        </label>
        <p className="mt-1 text-[14px] leading-relaxed text-slate">The payment code, or a link to the payment. We look on Stellar, Base and Arbitrum.</p>
        <textarea
          id="code"
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={3}
          required
          spellCheck={false}
          placeholder="0xc094333a4db4…"
          className="mt-3 w-full resize-none rounded-2xl border border-line bg-mist px-4 py-3 font-mono text-[14px] text-ink outline-none focus:border-navy-700"
        />
        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[13px] text-slate">
            Checking for <strong className="font-medium text-ink">{name}</strong>
          </p>
          <button disabled={busy} className="h-12 rounded-full bg-ink px-7 text-[15px] font-medium text-white hover:bg-navy-700 disabled:opacity-60">
            {busy ? "Checking every network…" : "Check it"}
          </button>
        </div>
        <div className="mt-5 border-t border-line pt-4">
          <p className="text-[13px] text-slate">Nothing to check yet? See how it answers:</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {EXAMPLES.map((x) => (
              <button
                key={x.label}
                type="button"
                disabled={busy}
                onClick={() => {
                  setText(x.code);
                  void run(x.code, x.net);
                }}
                className="h-9 rounded-full border border-line px-4 text-[13px] font-medium text-ink hover:bg-mist disabled:opacity-50"
              >
                {x.label}
              </button>
            ))}
          </div>
        </div>
      </form>

      <div aria-live="polite">
        {verdict ? (
          <section className={`mt-5 rounded-3xl border p-6 sm:p-8 ${LOOK[verdict.tone]}`}>
            <h2 className="flex items-start gap-3 text-[22px] font-semibold leading-snug tracking-tight text-ink">
              <span
                aria-hidden
                className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full text-[15px] font-bold ${
                  verdict.tone === "good" ? "bg-teal text-navy-900" : verdict.tone === "bad" ? "bg-rose text-white" : "bg-amber text-navy-900"
                }`}
              >
                {verdict.tone === "good" ? <Check /> : verdict.tone === "bad" ? "×" : "?"}
              </span>
              {verdict.title}
            </h2>
            <p className="mt-2.5 text-[15.5px] leading-relaxed text-ink/80 sm:pl-10">{verdict.text}</p>
            {verdict.facts.length ? (
              <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3 text-[14px] sm:pl-10 md:grid-cols-3">
                {verdict.facts.map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-[12.5px] text-slate">{k}</dt>
                    <dd className="break-words font-medium text-ink">{v}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
            <p className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-[14px] font-medium text-navy-700 sm:pl-10">
              {verdict.url ? (
                <a href={verdict.url} target="_blank" rel="noreferrer" className="hover:underline">
                  See the public record ↗
                </a>
              ) : null}
              {verdict.invoice && !verdict.example ? (
                <Link href={withNetwork(`/receipt?id=${verdict.invoice}`)} className="hover:underline">
                  Open the receipt
                </Link>
              ) : null}
            </p>
          </section>
        ) : null}
      </div>
    </div>
  );
}
