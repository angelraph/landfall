import type { Metadata } from "next";
import { Reveal } from "@/components/reveal";
import { ArrowRight, ButtonLink, Check, Container, Eyebrow, PageHero, TwoTone } from "@/components/ui";

export const metadata: Metadata = {
  title: "Product",
  description: "Landfall's receivables product: on-chain invoices, three pay-in routes, an exceptions queue, refunds to origin and a live Desk.",
};

const MODULES = [
  {
    tag: "Invoices",
    t: "An invoice is an on-chain object",
    d: "Amount, due date, hashed reference, status and running totals live in the contract. Your books and the ledger read the same record.",
    points: ["Open, Partial, Paid, Overpaid, Void", "Received = applied + surplus + refunded", "Void only while nothing has been received"],
  },
  {
    tag: "Pay-in",
    t: "Three routes, one destination",
    d: "CCTP from other chains, a W address for any Stellar wallet or exchange, and direct pay for connected wallets.",
    points: ["CCTP v2 with Landfall as the only caller", "CAP-84 muxed address per invoice", "One-signature pay from Varial (formerly Freighter)"],
  },
  {
    tag: "Exceptions",
    t: "Unknown money waits, it never guesses",
    d: "A payment with an unknown, void or garbled invoice number is kept as unassigned. The owner or an operator assigns it later, once per reference.",
    points: ["No reverts that strand funds", "Each reference attributed once", "Bounded by the unassigned balance"],
  },
  {
    tag: "Refunds",
    t: "Overpayments go home",
    d: "Surplus is reserved, never withdrawable, and can be returned on Stellar or burned back to the payer's chain through CCTP.",
    points: ["Refund route stored on first payment", "Burns rounded to CCTP units, dust stays", "State updated before the external call"],
  },
  {
    tag: "Treasury",
    t: "Owner and operator, cleanly separated",
    d: "An operator can attribute and refund. Only the owner can withdraw, and only what has been applied to invoices.",
    points: ["withdraw() ≤ available", "Two-party ownership transfer", "Built for a passkey smart-account owner"],
  },
  {
    tag: "Desk",
    t: "The finance view",
    d: "Live invoices, treasury figures and a full activity log, read straight from the chain, with public receipts for every invoice.",
    points: ["No database to drift", "Shareable receipts", "Every row links to the explorer"],
  },
];

export default function ProductPage() {
  return (
    <>
      <PageHero
        eyebrow="Product"
        strong="Receivables that settle themselves."
        muted="Built on Stellar, payable from anywhere."
      >
        <div className="flex flex-col gap-3 sm:flex-row">
          <ButtonLink href="/desk">
            Open the live Desk <ArrowRight />
          </ButtonLink>
          <ButtonLink href="/how-it-works" variant="secondary">
            How it works
          </ButtonLink>
        </div>
      </PageHero>

      <Container className="mt-16 grid gap-4 md:grid-cols-2">
        {MODULES.map((m, i) => (
          <Reveal key={m.tag} delay={(i % 2) * 80}>
            <div className="flex h-full flex-col rounded-3xl border border-line bg-white p-6 sm:p-8">
              <p className="font-mono text-[11.5px] uppercase tracking-[0.16em] text-navy-700">{m.tag}</p>
              <h2 className="mt-3 text-[22px] font-semibold leading-tight tracking-tight text-ink">{m.t}</h2>
              <p className="mt-3 text-[15px] leading-relaxed text-slate">{m.d}</p>
              <ul className="mt-6 space-y-2.5 border-t border-line pt-5">
                {m.points.map((p) => (
                  <li key={p} className="flex items-start gap-2.5 text-[14px] text-ink">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
                    {p}
                  </li>
                ))}
              </ul>
            </div>
          </Reveal>
        ))}
      </Container>

      <section className="mt-28">
        <Container>
          <Reveal>
            <Eyebrow>Why it&apos;s Stellar-native</Eyebrow>
            <TwoTone
              className="mt-5 max-w-4xl text-[32px] sm:text-[42px]"
              strong="It uses what only Stellar has."
              muted="No wrapped tokens, no side ledger, no off-chain balance."
            />
          </Reveal>
          <div className="mt-12 grid gap-px overflow-hidden rounded-3xl border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["Protocol 30 W addresses", "One pay-in address per invoice with no extra accounts."],
              ["Native USDC through CCTP", "Circle mints real USDC on Stellar (domain 27)."],
              ["Stellar Asset Contract", "USDC moves as the standard SAC token, including muxed events."],
              ["Soroban, 5-second finality", "Settlement and reconciliation in one transaction."],
            ].map(([t, d]) => (
              <div key={t} className="bg-white p-6">
                <h3 className="text-[16px] font-semibold text-ink">{t}</h3>
                <p className="mt-2 text-[14px] leading-relaxed text-slate">{d}</p>
              </div>
            ))}
          </div>
        </Container>
      </section>
    </>
  );
}
