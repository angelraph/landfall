import type { Metadata } from "next";
import { ArrowRight, ButtonLink, Container, PageHero } from "@/components/ui";

export const metadata: Metadata = {
  title: "About",
  description: "Why Landfall exists, where the name comes from, and what ships next.",
};

const ROADMAP: [string, string, string][] = [
  ["Done", "Invoices on Stellar's test network", "Create, pay, part-pay and refund"],
  ["Done", "Live Desk, Pay and Receipt pages", "Read straight from Stellar's public record, with payment from a Stellar wallet"],
  ["Done", "Paid from another network", "12 test dollars from Base paid an invoice on Stellar, and the extra went back to Base"],
  ["Done", "An address on Base for every invoice", "The customer just sends USDC. No wallet connection and no reference number"],
  ["Done", "Ready for real money, in beta", "Running on the real Stellar and Base networks, with every address published"],
  ["Done", "First real payment", "1.10 real dollars from Base paid an invoice on Stellar, and the extra went back"],
  ["Done", "Open to any business, with test money", "An account of its own in under a minute, with a fingerprint or face. Payments finish by themselves"],
  ["Done", "Tools for shops and AI assistants, with test money", "A developer kit, an example shop, and invoices that software can pay"],
  ["Done", "Open to any business, with real money, in early access", "Any Stellar wallet can open its own account. Invoices can be up to $100 for now"],
  ["Next", "An independent security review", "Before we raise that limit"],
  ["Next", "Fingerprint sign-up for real money", "After it has been tried on real phones. Today it opens test accounts"],
  ["Next", "Cash out to real banks", "With a licensed partner. You can practise the steps today with a test bank"],
];

export default function AboutPage() {
  return (
    <>
      <PageHero eyebrow="About" strong="Money should know where it's going." muted="Landfall makes sure it does." />

      <Container className="mt-16 grid gap-14 lg:grid-cols-[1fr_1fr]">
        <div className="space-y-5 text-[16.5px] leading-relaxed text-slate">
          <p>
            Digital dollars made it easy to send money anywhere. They didn&apos;t make it easy to <span className="text-ink">know what a payment is for</span>.
            A business paid this way still matches payments to invoices by hand, asks customers who sent what, and struggles to return money
            when someone pays too much.
          </p>
          <p>
            Two recent changes made a better way possible. Circle can now move real USDC to Stellar from other networks, and Stellar lets one
            account have as many payment addresses as it needs. Landfall puts them together: every invoice gets its own address, marks itself paid,
            and can send extra money back to where it came from.
          </p>
          <p>
            <span className="text-ink">Why “Landfall”?</span> Landfall is a ship reaching land after a long crossing. It is what happens to
            every payment here: it crosses from another network and arrives exactly where it belongs.
          </p>
        </div>
        <div className="rounded-3xl border border-line p-6 sm:p-8">
          <h2 className="text-[18px] font-semibold text-ink">Roadmap</h2>
          <ol className="mt-6 space-y-5">
            {ROADMAP.map(([s, t, d]) => (
              <li key={t} className="grid grid-cols-[64px_1fr] gap-4">
                <span
                  className={`h-fit w-fit rounded-full px-2.5 py-0.5 text-[11.5px] font-medium ${
                    s === "Done" ? "bg-teal/12 text-[#078a71]" : s === "Now" ? "bg-amber/15 text-[#9a6210]" : "bg-mist text-slate"
                  }`}
                >
                  {s}
                </span>
                <div>
                  <p className="text-[15px] font-medium text-ink">{t}</p>
                  <p className="mt-0.5 text-[13.5px] leading-relaxed text-slate">{d}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </Container>

      <Container className="mt-20">
        <div className="rounded-3xl bg-mist p-8 sm:p-10">
          <p className="text-[13px] font-medium uppercase tracking-[0.14em] text-slate">Built for</p>
          <p className="mt-3 max-w-3xl text-[22px] font-semibold leading-snug tracking-tight text-ink">
            Stellar Hacks: Full Orbit, December 2026. Open source, with every payment there for anyone to check.
          </p>
          <ButtonLink href="/verify" className="mt-7">
            See the evidence <ArrowRight />
          </ButtonLink>
        </div>
      </Container>
    </>
  );
}
