import type { Metadata } from "next";
import { ArrowRight, ButtonLink, Container, PageHero } from "@/components/ui";
import { NETWORKS, REPO_URL } from "@/lib/config";

export const metadata: Metadata = {
  title: "Developers",
  description: "Landfall contract reference: functions, errors, events, the CCTP hook format and how to run it locally.",
};

const FNS: [string, string, string][] = [
  ["create_invoice(amount, due, reference) → u64", "owner", "Issue an invoice. Amount is in 7-decimal USDC units."],
  ["void_invoice(id)", "owner", "Cancel an invoice that has received nothing."],
  ["pay(from, id, amount)", "payer", "Pay an Open or Partial invoice directly from a Stellar account."],
  ["settle_cctp(message, attestation) → Option<u64>", "anyone", "Complete a CCTP v2 transfer to Landfall and credit the invoice in its hook. Unknown invoices leave the money unassigned."],
  ["attribute(by, id, amount, reference)", "owner / operator", "Credit unassigned money, such as a W-address transfer, to an invoice. Each reference can be used once."],
  ["refund_cctp(by, id, max_fee) → i128", "owner / operator", "Burn an invoice's surplus back to the payer's chain through CCTP."],
  ["refund_stellar(by, id, to, amount)", "owner / operator", "Refund surplus to any Stellar address, including M and W addresses."],
  ["withdraw(to, amount)", "owner", "Withdraw applied funds. Never touches surplus or unassigned money."],
  ["set_operator(operator?) · set_owner(new_owner)", "owner", "Delegate day-to-day work; transfer ownership (both parties sign)."],
  ["invoice · config · totals · unassigned · next_id · is_attributed", "view", "Read-only state, free to simulate."],
];

const ERRORS: [number, string][] = [
  [1, "InvoiceNotFound"],
  [2, "InvalidAmount"],
  [3, "InvoiceNotPayable"],
  [4, "AlreadyAttributed"],
  [5, "ExceedsUnassigned"],
  [6, "ExceedsAvailable"],
  [7, "InvoiceHasPayments"],
  [8, "NoSurplus"],
  [9, "NoRefundRoute"],
  [10, "WrongDestinationDomain"],
  [11, "WrongDestinationCaller"],
  [12, "WrongMintRecipient"],
  [13, "MalformedMessage"],
  [14, "NothingMinted"],
  [15, "NotAuthorized"],
  [16, "MessageRejected"],
];

function Code({ children }: { children: string }) {
  return (
    <pre className="overflow-x-auto rounded-2xl bg-navy-950 p-5 font-mono text-[12.5px] leading-relaxed text-white/85">{children}</pre>
  );
}

export default function Developers() {
  const t = NETWORKS.testnet;
  return (
    <>
      <PageHero eyebrow="Developers" strong="The whole product is one contract." muted="Here is all of it.">
        <ButtonLink href="/integrate">
          Integrate it step by step <ArrowRight />
        </ButtonLink>
      </PageHero>

      <Container className="mt-14 grid gap-12 lg:grid-cols-[220px_1fr]">
        <nav className="hidden h-fit space-y-1 text-[14px] lg:sticky lg:top-24 lg:block" aria-label="On this page">
          {[
            ["#quickstart", "Quickstart"],
            ["#functions", "Functions"],
            ["#hook", "CCTP hook format"],
            ["#events", "Events"],
            ["#errors", "Errors"],
          ].map(([h, l]) => (
            <a key={h} href={h} className="block rounded-lg px-3 py-1.5 text-slate hover:bg-mist hover:text-ink">
              {l}
            </a>
          ))}
          <a href={REPO_URL} target="_blank" rel="noreferrer" className="block rounded-lg px-3 py-1.5 text-navy-700 hover:bg-mist">
            Source on GitHub ↗
          </a>
        </nav>

        <div className="min-w-0 space-y-16">
          <section id="quickstart" className="scroll-mt-24">
            <h2 className="headline text-[28px] text-ink">Quickstart</h2>
            <p className="mt-3 text-[15px] leading-relaxed text-slate">
              Rust with soroban-sdk 30 and Stellar CLI 30. Everything below runs against the live testnet deployment.
            </p>
            <div className="mt-5 space-y-3">
              <Code>{`git clone ${REPO_URL} && cd landfall
cargo test -p landfall          # 23 tests, including a randomized invariant
stellar contract build           # → target/wasm32v1-none/release/landfall.wasm`}</Code>
              <Code>{`# read invoice #1 on testnet
stellar contract invoke --network testnet \\
  --id ${t.landfall} \\
  -- invoice --id 1`}</Code>
            </div>
          </section>

          <section id="functions" className="scroll-mt-24">
            <h2 className="headline text-[28px] text-ink">Functions</h2>
            <div className="mt-5 overflow-hidden rounded-3xl border border-line">
              {FNS.map(([sig, who, d]) => (
                <div key={sig} className="grid gap-2 border-t border-line p-5 first:border-t-0 md:grid-cols-[1.2fr_110px_1fr] md:gap-5">
                  <code className="break-words font-mono text-[12.5px] text-ink">{sig}</code>
                  <span className="h-fit w-fit rounded-full bg-mist px-2.5 py-0.5 text-[11.5px] font-medium text-slate">{who}</span>
                  <p className="text-[14px] leading-relaxed text-slate">{d}</p>
                </div>
              ))}
            </div>
          </section>

          <section id="hook" className="scroll-mt-24">
            <h2 className="headline text-[28px] text-ink">CCTP hook format</h2>
            <p className="mt-3 text-[15px] leading-relaxed text-slate">
              Put this in <code className="font-mono">hookData</code> when calling <code className="font-mono">depositForBurnWithHook</code>{" "}
              with destination domain 27. Both <code className="font-mono">mintRecipient</code> and{" "}
              <code className="font-mono">destinationCaller</code> must be the Landfall contract id as bytes32. The Pay page builds all of
              this for you.
            </p>
            <div className="mt-5 overflow-x-auto rounded-3xl border border-line">
              <table className="w-full min-w-[520px] text-left text-[13.5px]">
                <thead className="bg-mist text-[12px] uppercase tracking-wider text-slate">
                  <tr>
                    <th className="px-5 py-3 font-medium">Bytes</th>
                    <th className="px-5 py-3 font-medium">Field</th>
                    <th className="px-5 py-3 font-medium">Value</th>
                  </tr>
                </thead>
                <tbody className="font-mono text-[12.5px]">
                  {[
                    ["0 to 7", "magic", '"LANDFALL"'],
                    ["8", "version", "1"],
                    ["9 to 16", "invoice id", "u64, big-endian"],
                    ["17 to 20", "refund domain (optional)", "u32, big-endian CCTP domain"],
                    ["21 to 52", "refund to (optional)", "bytes32, an EVM address left-padded"],
                  ].map(([b, f, v]) => (
                    <tr key={b} className="border-t border-line">
                      <td className="px-5 py-3 text-slate">{b}</td>
                      <td className="px-5 py-3 text-ink">{f}</td>
                      <td className="px-5 py-3 text-ink">{v}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-[13.5px] text-slate">17 bytes without a refund route, 53 with one. Anything else is treated as unassigned, never rejected.</p>
          </section>

          <section id="events" className="scroll-mt-24">
            <h2 className="headline text-[28px] text-ink">Events</h2>
            <Code>{`// topics: [name, indexed field]   data: map
invoice_created   [id]     { amount, due, reference }
payment_credited  [id]     { source: Direct|Cctp|Attributed, amount, applied, surplus, status, reference }
cctp_settled      [nonce]  { source_domain, message_sender, minted, invoice: Option<u64> }
surplus_refunded  [id]     { amount, domain: Option<u32>, recipient }
invoice_voided    [id]     {}
withdrawn                  { to, amount }
operator_set               { operator: Option<Address> }`}</Code>
          </section>

          <section id="errors" className="scroll-mt-24">
            <h2 className="headline text-[28px] text-ink">Errors</h2>
            <div className="mt-5 grid gap-px overflow-hidden rounded-3xl border border-line bg-line sm:grid-cols-2">
              {ERRORS.map(([n, name]) => (
                <div key={n} className="flex items-center gap-4 bg-white px-5 py-3">
                  <span className="w-6 font-mono text-[12.5px] text-slate">#{n}</span>
                  <span className="font-mono text-[13px] text-ink">{name}</span>
                </div>
              ))}
            </div>
          </section>
        </div>
      </Container>
    </>
  );
}
