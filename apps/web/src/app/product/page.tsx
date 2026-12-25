import type { Metadata } from "next";
import { Reveal } from "@/components/reveal";
import { ArrowRight, ButtonLink, Check, Container, Eyebrow, PageHero, TwoTone } from "@/components/ui";

export const metadata: Metadata = {
  title: "Product",
  description: "What Landfall does: payment links, invoices that mark themselves paid, one-click refunds and a clear view of who owes you.",
};

const MODULES = [
  {
    tag: "Invoices",
    t: "Write one in seconds",
    d: "A name, what it's for, an amount and, if you like, a due date. You get a link to share straight away.",
    points: ["Shows waiting, part paid, paid or overpaid", "What it's for is only visible to people with the link", "Cancel it any time before someone pays"],
  },
  {
    tag: "Payments",
    t: "Let people pay from where they are",
    d: "Customers can pay from an exchange, a wallet on Base, or a Stellar wallet. The page walks them through it.",
    points: ["No account needed to pay", "No reference number to type", "Part payments are added up for you"],
  },
  {
    tag: "Refunds",
    t: "Return extra money in one click",
    d: "When someone sends too much, the extra is kept apart from yours until you send it back.",
    points: ["Goes back to the network it came from, if a return address came with it", "You can't spend it by accident", "The customer can see it on their receipt"],
  },
  {
    tag: "Unmatched money",
    t: "Nothing gets lost",
    d: "If a payment arrives and we can't tell which invoice it's for, it waits safely in its own place.",
    points: ["Never put on the wrong invoice by guesswork", "You match it when you know", "Each payment can be used only once"],
  },
  {
    tag: "Your money",
    t: "Only you can take it out",
    d: "Withdraw what your invoices earned whenever you like. Sign in with your fingerprint or face on the test version.",
    points: ["Landfall's service can't withdraw", "Hand the account to someone else safely", "Practise a bank cash-out with a test bank"],
  },
  {
    tag: "Desk",
    t: "Everything on one page",
    d: "Who paid, who hasn't, what's yours and what needs sending back.",
    points: ["A receipt page for every invoice", "Download it all for your accountant", "Every payment links to its public record"],
  },
  {
    tag: "Check a payment",
    t: "Know if “I've paid” is true",
    d: "Paste the code your customer sent. Landfall looks on Stellar, Base and Arbitrum and gives you a plain answer.",
    points: ["Spots fake coins that call themselves USDC", "Spots payments made to somebody else", "Tells you which invoice it paid"],
  },
  {
    tag: "Proof of income",
    t: "Show what you earned",
    d: "Choose paid invoices and send one link. The reader's own browser checks each amount against the public record.",
    points: ["For a landlord, a bank or an embassy", "You choose what to show and what to leave out", "Changed descriptions and forged accounts are flagged"],
  },
];

export default function ProductPage() {
  return (
    <>
      <PageHero
        eyebrow="Product"
        strong="Invoices that keep track of themselves."
        muted="You do the work. Landfall watches for the money."
      >
        <div className="flex flex-col gap-3 sm:flex-row">
          <ButtonLink href="/try">
            Try it with test money <ArrowRight />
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
              <p className="text-[13.5px] font-medium text-navy-700">{m.tag}</p>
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
            <Eyebrow>Why Stellar</Eyebrow>
            <TwoTone className="mt-5 max-w-4xl text-[32px] sm:text-[42px]" strong="Built where payments are quick and cheap." muted="That's what Stellar was made for." />
          </Reveal>
          <div className="mt-12 grid gap-px overflow-hidden rounded-3xl border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["Seconds, not days", "A payment on Stellar is final in about five seconds, on weekends too."],
              ["Tiny fees", "Stellar's own fee is a fraction of a cent."],
              ["Real USDC", "Circle issues USDC on Stellar directly, so you never hold a copy or a stand-in."],
              ["An address for every invoice", "A recent Stellar upgrade made this possible. It's why nobody has to type a reference number."],
            ].map(([t, d]) => (
              <div key={t} className="bg-white p-6">
                <h3 className="text-[16.5px] font-semibold text-ink">{t}</h3>
                <p className="mt-2 text-[14.5px] leading-relaxed text-slate">{d}</p>
              </div>
            ))}
          </div>
        </Container>
      </section>
    </>
  );
}
