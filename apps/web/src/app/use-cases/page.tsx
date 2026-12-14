import type { Metadata } from "next";
import { Reveal } from "@/components/reveal";
import { ArrowRight, ButtonLink, Container, PageHero } from "@/components/ui";

export const metadata: Metadata = {
  title: "Use cases",
  description: "Who Landfall is for: exporters, agencies, marketplaces, anchors and API businesses paid in USDC across chains.",
};

const CASES = [
  {
    who: "Exporters",
    where: "Lagos → Berlin",
    story:
      "A cocoa exporter invoices a buyer whose treasury holds USDC on Base. The buyer pays from their usual wallet; the exporter receives USDC on Stellar, ready to cash out through a local anchor.",
    win: "No bridge app for the buyer, no unmatched wire for the exporter.",
  },
  {
    who: "Agencies & freelancers",
    where: "Nairobi → anywhere",
    story:
      "A design studio bills ten clients on four chains. Each invoice has its own link; part payments and deposits are tracked automatically on one Desk.",
    win: "Month-end reconciliation becomes a CSV export.",
  },
  {
    who: "Marketplaces",
    where: "Many buyers, many chains",
    story:
      "A B2B marketplace issues an invoice per order. Buyers pay from any supported chain or an exchange; overpayments go back to the buyer's own chain without a support ticket.",
    win: "Refunds stop being a manual job.",
  },
  {
    who: "Anchors & PSPs",
    where: "Stablecoin in, local currency out",
    story:
      "An anchor collects USDC for merchant invoices before paying out in local currency. W addresses replace fragile memo instructions for exchange deposits.",
    win: "Fewer stuck deposits, fewer manual tickets.",
  },
  {
    who: "API & SaaS businesses",
    where: "Usage billing",
    story:
      "A data API invoices customers monthly. Customers pay from their treasury chain, and the receipt page is the proof their auditors need.",
    win: "Every payment has a public, verifiable receipt.",
  },
  {
    who: "DAOs & grant programs",
    where: "Accountable payouts",
    story:
      "A grants team requests milestone payments from a multi-chain treasury. Each milestone is an invoice with its own status and on-chain history.",
    win: "Transparent from request to settlement.",
  },
];

export default function UseCases() {
  return (
    <>
      <PageHero
        eyebrow="Use cases"
        strong="For anyone paid in dollars"
        muted="by people on other chains."
      />
      <Container className="mt-16 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {CASES.map((c, i) => (
          <Reveal key={c.who} delay={(i % 3) * 70}>
            <article className="flex h-full flex-col rounded-3xl border border-line bg-white p-6 sm:p-7">
              <p className="font-mono text-[11.5px] uppercase tracking-[0.14em] text-slate">{c.where}</p>
              <h2 className="mt-3 text-[22px] font-semibold tracking-tight text-ink">{c.who}</h2>
              <p className="mt-3 flex-1 text-[15px] leading-relaxed text-slate">{c.story}</p>
              <p className="mt-6 rounded-2xl bg-mist p-4 text-[14px] font-medium leading-snug text-ink">{c.win}</p>
            </article>
          </Reveal>
        ))}
      </Container>
      <Container className="mt-20">
        <div className="flex flex-col items-start justify-between gap-6 rounded-3xl bg-navy-950 p-8 text-white sm:p-10 md:flex-row md:items-center">
          <div>
            <h2 className="headline text-[26px] sm:text-[32px]">See a real invoice settle.</h2>
            <p className="mt-2 text-[15px] text-white/60">Testnet invoices are live right now.</p>
          </div>
          <ButtonLink href="/desk" variant="teal">
            Open the Desk <ArrowRight />
          </ButtonLink>
        </div>
      </Container>
    </>
  );
}
