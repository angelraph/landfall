import type { Metadata } from "next";
import { Reveal } from "@/components/reveal";
import { ArrowRight, ButtonLink, Container, PageHero } from "@/components/ui";

export const metadata: Metadata = {
  title: "Who it's for",
  description: "Freelancers, studios, exporters, shops and anyone else who sends invoices and gets paid in digital dollars.",
};

const CASES = [
  {
    who: "Freelancers and studios",
    where: "Many clients, many apps",
    story: "Ada runs a small design studio. Her clients pay in digital dollars from whichever app they use. Each one gets a link, and Ada's Desk shows who has paid.",
    win: "No more “was that payment from you?”",
  },
  {
    who: "Small exporters",
    where: "Lagos to Berlin",
    story: "A cocoa exporter invoices a buyer in Germany who keeps digital dollars on Base. The buyer pays the way they always do, and the exporter sees that exact invoice paid.",
    win: "The buyer doesn't have to learn a new app.",
  },
  {
    who: "Online shops",
    where: "One invoice per order",
    story: "The shop's checkout creates an invoice for each order. When it's paid, the shop is told automatically and can ship.",
    win: "Orders and payments match without anyone checking.",
  },
  {
    who: "Marketplaces",
    where: "Lots of buyers",
    story: "Buyers sometimes pay twice, or pay too much. The extra is set aside, ready to go back.",
    win: "Refunds stop being detective work.",
  },
  {
    who: "Subscriptions and services",
    where: "The same bill, every month",
    story: "Send a link each month. Customers who pay in two halves see exactly what is left to pay.",
    win: "Every payment has a receipt to show an accountant.",
  },
  {
    who: "Charities and grant programmes",
    where: "Money people ask about",
    story: "Each grant payment is its own invoice with a public history, so donors can follow it.",
    win: "Anyone with the link can check it.",
  },
];

export default function UseCases() {
  return (
    <>
      <PageHero
        eyebrow="Who it's for"
        strong="For people who send invoices"
        muted="and are tired of chasing them."
      />
      <Container className="mt-16 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {CASES.map((c, i) => (
          <Reveal key={c.who} delay={(i % 3) * 70}>
            <article className="flex h-full flex-col rounded-3xl border border-line bg-white p-6 sm:p-7">
              <p className="text-[13.5px] font-medium text-navy-700">{c.where}</p>
              <h2 className="mt-3 text-[22px] font-semibold tracking-tight text-ink">{c.who}</h2>
              <p className="mt-3 flex-1 text-[15px] leading-relaxed text-slate">{c.story}</p>
              <p className="mt-6 rounded-2xl bg-mist p-4 text-[14px] font-medium leading-snug text-ink">{c.win}</p>
            </article>
          </Reveal>
        ))}
      </Container>
      <Container className="mt-10">
        <p className="max-w-3xl text-[14.5px] leading-relaxed text-slate">
          These are the businesses we built Landfall for, not customer stories. Anyone can open an account with test money. With a Stellar wallet you
          can open one for real money too, with invoices up to $100 until an independent security review is done.
        </p>
      </Container>
      <Container className="mt-16">
        <div className="flex flex-col items-start justify-between gap-6 rounded-3xl bg-navy-950 p-8 text-white sm:p-10 md:flex-row md:items-center">
          <div>
            <h2 className="headline text-[26px] sm:text-[32px]">See yourself in one of these?</h2>
            <p className="mt-2 text-[15px] text-white/60">Send your first test invoice. It takes about a minute.</p>
          </div>
          <ButtonLink href="/try" variant="teal">
            Try it now <ArrowRight />
          </ButtonLink>
        </div>
      </Container>
    </>
  );
}
