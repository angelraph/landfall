import type { Metadata } from "next";
import { Reveal } from "@/components/reveal";
import { ArrowRight, ButtonLink, Container, PageHero } from "@/components/ui";
import { REPO_URL } from "@/lib/config";

export const metadata: Metadata = {
  title: "Changelog",
  description: "How Landfall was built during Stellar Hacks: Full Orbit, day by day, with the commit behind each step.",
};

/** [UTC time, commit, title, detail]. Times are the commit times. */
type Entry = [string, string, string, string];
const DAYS: { day: string; note: string; items: Entry[] }[] = [
  {
    day: "24 December",
    note: "Mainnet",
    items: [
      ["09:34", "cc427a3", "Paid by W address on mainnet", "A plain 1 USDC transfer with no memo, credited automatically 10 seconds later. The Pay page now blocks a second payment while the first is being credited."],
      ["09:29", "d832e6e", "Send to a W address from Freighter", "Also fixed: wallet links on mainnet named the testnet USDC issuer. The relayer re-reads recent blocks, so a lagging node can't hide a payment."],
      ["09:26", "3130d03", "Second EVM chain proven", "A test invoice paid from Arbitrum Sepolia, settled on Stellar and refunded to Arbitrum."],
      ["09:17", "d279741", "First mainnet payment", "1.10 USDC sent on Base settled on Stellar 25 seconds later. The overpayment went back to Base."],
      ["08:57", "0e50166", "Withdraw from Desk", "The owner can move settled USDC to their own wallet."],
      ["08:37", "7d21e52", "Contracts on mainnet", "Landfall on Stellar and the deposit factory on Base, with a network switch across the site."],
    ],
  },
  {
    day: "23 December",
    note: "One address on every chain",
    items: [
      ["04:20", "b1a52fe", "A page that checks itself", "/verify re-reads every claim from the chain in the visitor's browser."],
      ["04:09", "4ad8abd", "Same deposit address on every EVM chain", "One factory address everywhere, a relayer for several chains, and signed webhooks."],
    ],
  },
  {
    day: "15 December",
    note: "Just send USDC",
    items: [
      ["01:47", "68d8cfe", "One-command demo", "Creates an invoice, pays it, refunds the surplus and prints every hash."],
      ["01:44", "8905118", "Deposit address on the Pay page", "Fixed a USDC rounding error and narrow-screen overflow along the way."],
      ["01:37", "0563a8d", "A deposit address per invoice", "The payer sends USDC on Base Sepolia; anyone can move it on to Stellar, and only to that invoice."],
      ["01:31", "68643f8", "Threat model", "What the contracts enforce, and what they trust."],
    ],
  },
  {
    day: "14 December",
    note: "First day",
    items: [
      ["22:02", "ee20a01", "Automatic relayer", "Settles CCTP payments and credits W-address transfers, each exactly once."],
      ["21:39", "2533e90", "Cross-chain round trip", "Base Sepolia to a Stellar invoice, with the refund back to Base Sepolia."],
      ["20:25", "97aa150", "The site", "Live Desk, Pay, Receipt and Network pages, read straight from the chain."],
      ["19:46", "4035dae", "The contract", "Invoices payable by CCTP, W address or direct pay."],
    ],
  },
];

export default function ChangelogPage() {
  return (
    <>
      <PageHero eyebrow="Changelog" strong="Built in the open," muted="during Stellar Hacks: Full Orbit. Every step links to its commit.">
        <ButtonLink href={`${REPO_URL}/commits/main`} variant="secondary">
          Full history on GitHub <ArrowRight />
        </ButtonLink>
      </PageHero>

      <Container className="mt-14 space-y-16">
        {DAYS.map((d) => (
          <section key={d.day} className="grid gap-6 lg:grid-cols-[240px_1fr]">
            <div className="h-fit lg:sticky lg:top-24">
              <h2 className="headline text-[26px] text-ink">{d.day}</h2>
              <p className="mt-1 text-[14px] text-slate">{d.note}</p>
            </div>
            <ol className="relative space-y-8 border-l border-line pl-6 sm:pl-8">
              {d.items.map(([time, hash, title, detail]) => (
                <li key={hash} className="relative">
                  <span className="absolute -left-6 top-2 h-2.5 w-2.5 -translate-x-1/2 rounded-full border-2 border-white bg-teal ring-1 ring-teal/40 sm:-left-8" />
                  <Reveal>
                    <h3 className="text-[17px] font-semibold text-ink">{title}</h3>
                    <p className="mt-1 max-w-2xl text-[14.5px] leading-relaxed text-slate">{detail}</p>
                    <p className="mt-2 font-mono text-[12px] text-slate">
                      {time} UTC ·{" "}
                      <a href={`${REPO_URL}/commit/${hash}`} target="_blank" rel="noreferrer" className="inline-block py-1 text-navy-700 hover:underline">
                        {hash} ↗
                      </a>
                    </p>
                  </Reveal>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </Container>
    </>
  );
}
