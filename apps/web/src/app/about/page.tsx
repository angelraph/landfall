import type { Metadata } from "next";
import { ArrowRight, ButtonLink, Container, PageHero } from "@/components/ui";

export const metadata: Metadata = {
  title: "About",
  description: "Why Landfall exists, where the name comes from, and what ships next.",
};

const ROADMAP: [string, string, string][] = [
  ["Done", "Landfall contract on Stellar testnet", "Invoices, direct pay, settlement from other chains, W addresses and refunds"],
  ["Done", "Live Desk, Pay and Receipt pages", "Read straight from the chain, wallet payments through Varial (formerly Freighter)"],
  ["Done", "End-to-end CCTP on testnet", "12 USDC from Base Sepolia settled into an invoice on Stellar, surplus refunded back to Base Sepolia"],
  ["Done", "Per-invoice deposit address on Base", "The payer just sends USDC, and anyone can move it on to Stellar"],
  ["Done", "Contracts on Stellar and Base mainnet", "In beta ahead of an independent audit, with every address published"],
  ["Done", "First mainnet payment", "1.10 USDC from Base settled into an invoice on Stellar, with the overpayment refunded to Base"],
  ["Done", "Open to any business, on testnet", "Its own contract in under a minute, with a fingerprint or face. Payments settle on our hosted service, with nobody's computer on"],
  ["Done", "Developer kit, example shop and AI assistants, on testnet", "Signed notifications for every payment, and invoices software can pay with x402"],
  ["Next", "An independent audit", "Before any business but ours uses it on mainnet"],
  ["Next", "Open to any business, on mainnet", "The same factory and hosted settlement, after the audit"],
  ["Next", "Cash out to real banks", "With a licensed Stellar anchor. The steps work today with Stellar's public test anchor"],
];

export default function AboutPage() {
  return (
    <>
      <PageHero eyebrow="About" strong="Money should know where it's going." muted="Landfall makes sure it does." />

      <Container className="mt-16 grid gap-14 lg:grid-cols-[1fr_1fr]">
        <div className="space-y-5 text-[16.5px] leading-relaxed text-slate">
          <p>
            Stablecoins solved moving dollars. They didn&apos;t solve <span className="text-ink">knowing what a payment is for</span>. A
            business paid in USDC still matches transfers to invoices by hand, chases missing memos, and has no clean way to return an
            overpayment to a client on another chain.
          </p>
          <p>
            Stellar now has the pieces to fix that natively: Circle&apos;s CCTP mints real USDC on Stellar from other chains, and Protocol 30
            gives every contract unlimited pay-in addresses. Landfall joins them into one product: an invoice you can pay from another network, that
            reconciles itself and can refund to where the money came from.
          </p>
          <p>
            <span className="text-ink">Why “Landfall”?</span> Landfall is a ship reaching land after a long crossing. It is what happens to
            every payment here: it crosses from another chain and arrives exactly where it belongs.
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
            Stellar Hacks: Full Orbit, December 2026. Open source, with every contract address and transaction published.
          </p>
          <ButtonLink href="/network" className="mt-7">
            See the evidence <ArrowRight />
          </ButtonLink>
        </div>
      </Container>
    </>
  );
}
