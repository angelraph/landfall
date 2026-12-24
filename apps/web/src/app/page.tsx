import Link from "next/link";
import { HeroOrbit } from "@/components/hero-orbit";
import { LiveStrip } from "@/components/live";
import { InvoiceTable } from "@/components/invoice-table";
import { Reveal } from "@/components/reveal";
import { ArrowRight, ButtonLink, Check, Container, Eyebrow, TwoTone } from "@/components/ui";
import { ContractLink, NetworkLabel } from "@/components/network-gate";
import { NETWORKS } from "@/lib/config";
import { invoiceWAddress, shortAddr } from "@/lib/strkey";

const CHAINS = [
  "Base",
  "Ethereum",
  "Arbitrum",
  "Optimism",
  "Polygon",
  "Avalanche",
  "Solana",
  "Any Stellar wallet",
  "Exchange withdrawals",
];

export default function Home() {
  const t = NETWORKS.testnet;
  const w = invoiceWAddress(t.landfall!, 1);
  return (
    <>
      {/* HERO: Linear-style inset dark panel, Stripe-style live data, Mercury-style calm CTA */}
      <section className="px-2 pt-1 sm:px-4">
        <div className="relative overflow-hidden rounded-[28px] bg-navy-950 text-white sm:rounded-[36px]">
          <div className="pointer-events-none absolute inset-0 bg-grid-dark [mask-image:radial-gradient(ellipse_at_60%_40%,#000_30%,transparent_75%)]" />
          <div className="pointer-events-none absolute -left-40 -top-40 h-[520px] w-[520px] rounded-full bg-navy-700/40 blur-[120px]" />
          <div className="pointer-events-none absolute -bottom-48 right-0 h-[480px] w-[620px] rounded-full bg-teal/15 blur-[140px]" />

          <Container className="relative grid items-center gap-10 pb-12 pt-12 sm:pt-16 lg:grid-cols-[1.02fr_1fr] lg:gap-6 lg:pb-16 lg:pt-20">
            <div>
              <Link
                href="/verify"
                className="group inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.04] py-1 pl-1 pr-3 text-[12.5px] text-white/75 transition-colors hover:border-white/25"
              >
                <span className="rounded-full bg-teal px-2 py-0.5 text-[11px] font-semibold text-navy-900">Live</span>
                Already moving real dollars from Base to Stellar and back
                <ArrowRight className="h-3.5 w-3.5 shrink-0 transition-transform group-hover:translate-x-0.5" />
              </Link>

              <h1 className="display mt-7 text-balance text-[42px] sm:text-[60px] lg:text-[70px]">
                Get paid in dollars <span className="text-arrival">from anywhere.</span>
              </h1>
              <p className="mt-5 text-balance text-[21px] font-medium tracking-tight text-white/60 sm:text-[25px]">
                Know who paid. Send back what&apos;s extra.
              </p>
              <p className="mt-6 max-w-xl text-[16px] leading-relaxed text-white/70 sm:text-[17px]">
                Send your customer a link. They pay in digital dollars from the app or network they already use. The money lands in your
                account on Stellar, and the right invoice marks itself paid. No reference numbers, no spreadsheets.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <ButtonLink href="/try" variant="teal" className="h-12 px-6 text-[15.5px]">
                  Try it now <ArrowRight />
                </ButtonLink>
                <ButtonLink href="/how-it-works" variant="ghost-dark" className="h-12 px-6 text-[15.5px]">
                  See how it works
                </ButtonLink>
              </div>
              <p className="mt-3 text-[13px] text-white/45">About a minute. No wallet, no sign-up, test money.</p>
              <div className="mt-10 border-t border-white/10 pt-5">
                <LiveStrip />
              </div>
            </div>

            <div className="relative -mx-2 sm:mx-0">
              <HeroOrbit />
              <p className="mt-2 text-center font-mono text-[10.5px] text-white/35">
                One invoice&apos;s life: paid from three places, then an overpayment refunded. The figures beside it are live.
              </p>
            </div>
          </Container>
        </div>
      </section>

      {/* Mercury-style honest disclaimer */}
      <Container className="mt-4">
        <div className="flex flex-col items-start gap-2 rounded-2xl bg-mist px-4 py-3 text-[12.5px] text-slate sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <span>
            <strong className="font-medium text-ink">Live on Stellar mainnet and testnet.</strong> Every number on this site is read from the chain
            as you watch. The contracts are open source and unaudited.
          </span>
          <Link href="/security" className="shrink-0 font-medium text-navy-700 hover:underline">
            Read the trust model →
          </Link>
        </div>
      </Container>

      {/* Chain marquee */}
      <section className="mt-16">
        <Container>
          <p className="text-center text-[13px] text-slate">Get paid in USDC from</p>
        </Container>
        <div className="mask-fade-x mt-5 overflow-hidden">
          <div className="flex w-max animate-marquee gap-3 pr-3">
            {[...CHAINS, ...CHAINS].map((c, i) => (
              <span
                key={i}
                className="whitespace-nowrap rounded-full border border-line bg-white px-5 py-2.5 text-[14.5px] font-medium text-ink/80"
              >
                {c}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Problem */}
      <section className="mt-28">
        <Container>
          <Reveal>
            <Eyebrow>The problem</Eyebrow>
            <TwoTone
              className="mt-5 max-w-4xl text-[32px] sm:text-[44px]"
              strong="Stablecoin payments arrive without a name."
              muted="A missing memo, a client on the wrong chain, an overpayment you can't send back. Someone reconciles it by hand, every time."
            />
          </Reveal>
          <div className="mt-14 grid gap-4 md:grid-cols-3">
            {[
              {
                k: "01",
                t: "The memo gets lost",
                d: "Exchanges and wallets drop or mangle memos. The money reaches your account, but nobody knows which invoice it pays.",
              },
              {
                k: "02",
                t: "Your client is on another chain",
                d: "Their USDC sits on Base or Ethereum. Bridging means extra apps, a second address and a support ticket when it lands in the wrong place.",
              },
              {
                k: "03",
                t: "Over and under payments",
                d: "Fees, typos and double sends leave balances nobody owns. Refunds are manual and often impossible across chains.",
              },
            ].map((p, i) => (
              <Reveal key={p.k} delay={i * 90}>
                <div className="h-full rounded-2xl border border-line bg-white p-6 sm:p-7">
                  <span className="font-mono text-[12px] text-slate-light">{p.k}</span>
                  <h3 className="mt-6 text-[19px] font-semibold tracking-tight text-ink">{p.t}</h3>
                  <p className="mt-2.5 text-[15px] leading-relaxed text-slate">{p.d}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </Container>
      </section>

      {/* Bento: Stripe-style cards with live mini UIs */}
      <section className="mt-32">
        <Container>
          <Reveal>
            <Eyebrow>Three ways to land</Eyebrow>
            <TwoTone
              className="mt-5 max-w-4xl text-[32px] sm:text-[44px]"
              strong="Every invoice can be paid three ways."
              muted="All three end in the same place: one contract on Stellar that knows what each dollar is for."
            />
          </Reveal>

          <div className="mt-14 grid gap-4 lg:grid-cols-6">
            {/* CCTP */}
            <Reveal className="lg:col-span-4">
              <div className="relative h-full overflow-hidden rounded-3xl bg-navy-950 p-6 text-white sm:p-8">
                <div className="pointer-events-none absolute inset-0 bg-grid-dark opacity-60" />
                <div className="relative">
                  <p className="font-mono text-[11.5px] uppercase tracking-[0.16em] text-teal">From another chain</p>
                  <h3 className="mt-3 max-w-md text-[24px] font-semibold leading-tight tracking-tight">
                    USDC on Base lands as native USDC on Stellar, attached to the invoice.
                  </h3>
                  <p className="mt-3 max-w-lg text-[15px] leading-relaxed text-white/60">
                    Landfall is the mint recipient and the only allowed caller of Circle&apos;s CCTP message. The invoice number travels in the
                    hook data, so settlement and reconciliation are one transaction. No wrapped tokens and no relayer you have to trust.
                  </p>
                  <div className="mt-8 grid gap-2 sm:grid-cols-3">
                    {[
                      { s: "1", t: "Burn on Base", d: "depositForBurnWithHook" },
                      { s: "2", t: "Circle attests", d: "IRIS attestation" },
                      { s: "3", t: "Settle on Stellar", d: "settle_cctp → Paid" },
                    ].map((x, i) => (
                      <div key={x.s} className="relative rounded-xl border border-white/10 bg-white/[0.04] p-4">
                        <span className="grid h-6 w-6 place-items-center rounded-full bg-teal/15 font-mono text-[11px] text-teal">
                          {x.s}
                        </span>
                        <p className="mt-3 text-[14px] font-medium">{x.t}</p>
                        <p className="mt-1 font-mono text-[11px] text-white/45">{x.d}</p>
                        {i < 2 ? (
                          <span className="absolute -right-2 top-1/2 hidden h-px w-4 bg-teal/40 sm:block" />
                        ) : null}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </Reveal>

            {/* W address */}
            <Reveal className="lg:col-span-2" delay={80}>
              <div className="flex h-full flex-col rounded-3xl border border-line bg-white p-6 sm:p-8">
                <p className="font-mono text-[11.5px] uppercase tracking-[0.16em] text-navy-700">From any Stellar wallet</p>
                <h3 className="mt-3 text-[22px] font-semibold leading-tight tracking-tight text-ink">
                  Each invoice has its own address. No memo.
                </h3>
                <p className="mt-3 text-[15px] leading-relaxed text-slate">
                  A CAP-84 muxed contract address carries the invoice number inside it. Exchanges and wallets just send.
                </p>
                <div className="mt-auto pt-6">
                  <div className="rounded-xl bg-mist p-3.5">
                    <p className="text-[11px] text-slate">Invoice #0001 pay-in address</p>
                    <p className="mt-1 break-all font-mono text-[12px] leading-relaxed text-ink">{w}</p>
                  </div>
                  <p className="mt-2.5 flex items-center gap-1.5 text-[12px] text-[#078a71]">
                    <Check className="h-3.5 w-3.5" /> Paid on testnet by a plain transfer
                  </p>
                </div>
              </div>
            </Reveal>

            {/* Direct */}
            <Reveal className="lg:col-span-2" delay={60}>
              <div className="flex h-full flex-col rounded-3xl border border-line bg-white p-6 sm:p-8">
                <p className="font-mono text-[11.5px] uppercase tracking-[0.16em] text-navy-700">From a connected wallet</p>
                <h3 className="mt-3 text-[22px] font-semibold leading-tight tracking-tight text-ink">One signature, settled.</h3>
                <p className="mt-3 text-[15px] leading-relaxed text-slate">
                  Varial (formerly Freighter), xBull, Lobstr or a passkey wallet call <code className="font-mono text-[13px]">pay</code> directly. Part
                  payments and overpayments are tracked to the stroop.
                </p>
                <div className="mt-auto pt-6">
                  <div className="flex items-center justify-between rounded-xl border border-line p-3">
                    <span className="text-[13px] text-slate">Invoice #0003</span>
                    <span className="rounded-full bg-ink px-3 py-1.5 text-[12.5px] font-medium text-white">Pay 48.00 USDC</span>
                  </div>
                </div>
              </div>
            </Reveal>

            {/* Refund */}
            <Reveal className="lg:col-span-4" delay={120}>
              <div className="relative h-full overflow-hidden rounded-3xl border border-line bg-gradient-to-br from-white to-mist p-6 sm:p-8">
                <div className="grid gap-8 sm:grid-cols-[1.1fr_1fr] sm:items-center">
                  <div>
                    <p className="font-mono text-[11.5px] uppercase tracking-[0.16em] text-navy-700">Refund to origin</p>
                    <h3 className="mt-3 text-[24px] font-semibold leading-tight tracking-tight text-ink">
                      Overpaid from Base? It goes back to Base.
                    </h3>
                    <p className="mt-3 text-[15px] leading-relaxed text-slate">
                      Landfall stores the refund route that came with the payment. One click burns the surplus on Stellar and Circle mints
                      it back to the payer&apos;s address on their own chain. Crypto finally gets a clean refund.
                    </p>
                  </div>
                  <div className="rounded-2xl border border-line bg-white p-4 font-mono text-[12px] shadow-[0_20px_50px_-30px_rgba(10,31,68,0.35)]">
                    <div className="flex justify-between text-slate">
                      <span>INV-0042</span>
                      <span className="text-[#0d7d96]">Overpaid</span>
                    </div>
                    <div className="mt-3 space-y-1.5 text-ink">
                      <div className="flex justify-between">
                        <span>Amount</span>
                        <span>100.00</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Received</span>
                        <span>130.00</span>
                      </div>
                      <div className="flex justify-between text-[#0d7d96]">
                        <span>Surplus</span>
                        <span>30.00</span>
                      </div>
                    </div>
                    <div className="mt-4 rounded-lg bg-ink px-3 py-2 text-center text-white">Refund 30.00 to Base 0x8f3…21c</div>
                  </div>
                </div>
              </div>
            </Reveal>
          </div>
        </Container>
      </section>

      {/* Linear-style product frame with real data */}
      <section className="mt-32">
        <Container>
          <Reveal>
            <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
              <div>
                <Eyebrow>The Desk</Eyebrow>
                <TwoTone
                  className="mt-5 max-w-3xl text-[32px] sm:text-[44px]"
                  strong="Watch invoices settle themselves."
                  muted="This table is the contract itself, read live."
                />
              </div>
              <ButtonLink href="/desk" variant="secondary" className="self-start md:self-auto">
                Open the full Desk <ArrowRight />
              </ButtonLink>
            </div>
          </Reveal>
          <Reveal delay={100}>
            <div className="mt-10 overflow-hidden rounded-3xl bg-navy-950 p-2 shadow-[0_40px_100px_-40px_rgba(10,31,68,0.6)] sm:p-3">
              <div className="flex items-center gap-2 px-3 py-2.5">
                <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
                <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
                <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
                <span className="ml-3 truncate font-mono text-[11.5px] text-white/40">
                  landfall · <NetworkLabel lower /> · <ContractLink short />
                </span>
              </div>
              <div className="rounded-2xl border border-white/8 bg-navy-900">
                <InvoiceTable dark limit={6} />
              </div>
            </div>
          </Reveal>
        </Container>
      </section>

      {/* Features */}
      <section className="mt-32">
        <Container>
          <Reveal>
            <Eyebrow>Built for finance teams</Eyebrow>
            <TwoTone
              className="mt-5 max-w-4xl text-[32px] sm:text-[44px]"
              strong="Reconciliation is a property of the contract,"
              muted="not a spreadsheet you fix on Friday."
            />
          </Reveal>
          <div className="mt-14 grid gap-x-10 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
            {[
              ["Know what every dollar is for", "Each credit names its invoice, source chain and reference. Unknown money waits in an exceptions queue, never in the wrong place."],
              ["Track part payments to the stroop", "Open, Partial, Paid, Overpaid and Void live on-chain, so your books and the ledger cannot drift apart."],
              ["Refund without a support ticket", "Surplus goes back to the payer on Stellar, or to their own chain through CCTP, with one signed call."],
              ["Never credit the same payment twice", "Every external reference can be attributed once. Replays are rejected by the contract, not by policy."],
              ["Let a clerk work, not withdraw", "An operator key can attribute and refund. Only the owner, ideally a passkey smart account, can move treasury."],
              ["Prove it to anyone", "Every receipt links the source-chain transaction, the Circle message and the Stellar settlement."],
            ].map(([title, d], i) => (
              <Reveal key={title} delay={(i % 3) * 80}>
                <div className="border-t border-line pt-6">
                  <h3 className="text-[17px] font-semibold tracking-tight text-ink">{title}</h3>
                  <p className="mt-2.5 text-[15px] leading-relaxed text-slate">{d}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </Container>
      </section>

      {/* Stats band (real, verifiable) */}
      <section className="mt-32">
        <Container>
          <div className="grid overflow-hidden rounded-3xl border border-line sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["~5 s", "Stellar finality once a payment lands"],
              ["27", "Circle CCTP domain for Stellar, live on mainnet"],
              ["23", "contract tests, including a 200-step randomized invariant"],
              ["0", "memos needed to match a payment"],
            ].map(([v, l], i) => (
              <div
                key={l}
                className={`p-7 sm:p-8 ${i > 0 ? "border-t border-line sm:border-t-0" : ""} ${
                  i % 2 === 1 ? "sm:border-l" : ""
                } ${i >= 2 ? "sm:border-t lg:border-t-0" : ""} ${i === 2 ? "lg:border-l" : ""} border-line`}
              >
                <p className="text-[44px] font-semibold tracking-tight text-ink">{v}</p>
                <p className="mt-1 text-[14px] leading-relaxed text-slate">{l}</p>
              </div>
            ))}
          </div>
        </Container>
      </section>

      {/* Trust */}
      <section className="mt-32">
        <Container className="grid gap-12 lg:grid-cols-2 lg:items-center">
          <Reveal>
            <Eyebrow>Trust you can read</Eyebrow>
            <TwoTone
              className="mt-5 text-[32px] sm:text-[44px]"
              strong="Nothing to trust that you can't check."
              muted="The rules are in the contract, and the code is public."
            />
            <ButtonLink href="/security" variant="secondary" className="mt-8">
              Security & trust model <ArrowRight />
            </ButtonLink>
          </Reveal>
          <div className="grid gap-3">
            {[
              ["Permissionless settlement", "Anyone can submit a Circle message and attestation. The contract checks the destination, caller and recipient itself."],
              ["Funds can't be misassigned", "Unknown or void invoices leave money unassigned instead of reverting or guessing. The owner assigns it later."],
              ["Invariants tested", "Balance always covers available plus held. Received always equals applied plus surplus plus refunded."],
            ].map(([t, d], i) => (
              <Reveal key={t} delay={i * 80}>
                <div className="flex gap-4 rounded-2xl border border-line p-5">
                  <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-teal/12 text-[#078a71]">
                    <Check />
                  </span>
                  <div>
                    <h3 className="text-[16px] font-semibold text-ink">{t}</h3>
                    <p className="mt-1 text-[14.5px] leading-relaxed text-slate">{d}</p>
                  </div>
                </div>
              </Reveal>
            ))}
          </div>
        </Container>
      </section>

      {/* Final CTA */}
      <section className="mt-32 px-2 sm:px-4">
        <div className="relative overflow-hidden rounded-[28px] bg-navy-950 px-6 py-20 text-center text-white sm:rounded-[36px] sm:py-28">
          <div className="pointer-events-none absolute inset-0 bg-grid-dark [mask-image:radial-gradient(ellipse_at_center,#000_20%,transparent_70%)]" />
          <div className="pointer-events-none absolute left-1/2 top-full h-[400px] w-[800px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-teal/25 blur-[120px]" />
          <div className="relative">
            <h2 className="display mx-auto max-w-3xl text-balance text-[38px] sm:text-[60px]">
              Send one link. <span className="text-arrival">Get paid from anywhere.</span>
            </h2>
            <p className="mx-auto mt-5 max-w-xl text-[16px] leading-relaxed text-white/60">
              Try the full flow on testnet. Open an invoice, pay it from a wallet or another chain, and watch it settle.
            </p>
            <div className="mt-9 flex flex-col justify-center gap-3 sm:flex-row">
              <ButtonLink href="/pay?id=2&net=testnet" variant="teal">
                Pay a testnet invoice <ArrowRight />
              </ButtonLink>
              <ButtonLink href="/developers" variant="ghost-dark">
                Read the docs
              </ButtonLink>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
