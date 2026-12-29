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
    day: "29 December",
    note: "Wallet apps on phones",
    items: [["02:22", "f4560e1", "Connect a wallet app on your phone", "Open Varial from the page, or scan a code from a computer. It uses WalletConnect, and you approve in your own app."],
      ["03:20", "b4a0871", "Fixed: Varial opened but didn't connect", "Our link was missing part of Varial's address, so the app ignored it. The page also reconnects when you come back to it, and tells you if the app is on the wrong network."],
      ["04:13", "b658adf", "Fixed: signing on a phone could fail after you approved", "If you spent a minute in your wallet app, the page gave up before your signature arrived. It now waits for it."],
      ["08:53", "c627ee1", "A tester opened a live business", "Ifeanyi studio used the Varial app on their phone and made a $1 invoice on mainnet. Both transactions are on the Verify page."],
      ["09:01", "54bfe69", "First payment to a business that isn't ours", "Ifeanyi studio's $1 invoice was paid with real USDC from Base and credited on Stellar 22 seconds later."],
      ["09:40", "d33e27a", "Desk shows when you can withdraw", "Our first outside business was paid and looked for the money in their wallet. Desk now says at the top how much is ready, with a button to withdraw it."],
      ["09:49", "90c2154", "First withdrawal by a business that isn't ours", "Ifeanyi studio moved the $1 to their own wallet, from their phone. The transaction is on the Verify page."],
    ],
  },
  {
    day: "28 December",
    note: "More wallets, and phones",
    items: [
      ["04:49", "ec896d8", "Choose your Stellar wallet", "Varial, LOBSTR, xBull, Albedo and five more. xBull and Albedo open as a web page, so they can be used on a phone with nothing to install."],
      ["04:49", "ec896d8", "Every signature is checked", "Before anything is sent, the site makes sure the wallet returned the same transaction, signed by the right account on the right network."],
    ],
  },
  {
    day: "27 December",
    note: "Wallets found every time",
    items: [
      ["07:23", "16862eb", "Slow wallets are found", "A sleeping wallet extension can take several seconds to wake up. The site used to stop after two and say there was no wallet. Now it waits, and explains what to check."],
      ["07:23", "16862eb", "Test mode and Live mode", "Clearer names for the switch at the top of every page."],
    ],
  },
  {
    day: "25 December",
    note: "Easier to use, harder to fool",
    items: [
      ["10:07", "fa50211", "Real money, open to any business", "Anyone with a Stellar wallet can open their own mainnet account for about 0.14 XLM. Invoices can be up to $100 until an independent security review. The pay page now refuses accounts Landfall didn't open."],
      ["09:17", "af697e7", "Check a payment", "Paste the code a customer sent. It says if the payment is real, counterfeit, or went to someone else."],
      ["09:17", "af697e7", "Proof of income", "One link to the paid invoices you choose. The reader's own browser checks every amount."],
      ["09:17", "af697e7", "Try to steal it", "Seven attacks on the live mainnet contract, answered by a public Stellar node. All seven are refused."],
      ["09:17", "af697e7", "Cancel and share", "Cancel an invoice nobody has paid. Send a link by WhatsApp or email. Also fixed: Desk showed only the twelve latest invoices."],
      ["23:50", "6e3d0bd", "The demo video", "Recorded on the live site, with real transactions."],
    ],
  },
  {
    day: "24 December",
    note: "Mainnet, then open to everyone",
    items: [
      ["15:00", "32fff74", "Mainnet settles through the site too", "Our own relayer is switched off. A real payment from Base was then settled in 16 seconds, and the extra was back in the payer's wallet 11 seconds after the owner approved it."],
      ["13:59", "837090c", "Closed pages finish by themselves", "Money left at a deposit address is found and moved on even if nobody opens the invoice again."],
      ["13:53", "d6a426b", "Invoice words can't be guessed", "The chain's fingerprint of who and what an invoice is for now includes a random key that only the link carries."],
      ["13:49", "350477f", "AI assistants, x402 and bank cash-out", "An assistant can send, check and pay invoices inside limits. Desk can cash out through Stellar's public test anchor."],
      ["13:11", "3e6eeac", "Developer kit and example shop", "Also fixed: Base's blocks are ten times faster than they were, so waits are now measured in time, not blocks."],
      ["11:27", "6000244", "Sign up with a fingerprint or face", "The business owner is a passkey. No wallet, no secret words, no network fee."],
      ["11:06", "d272c89", "Try it with no wallet", "Open a business, get paid from Base and send back the extra, in the browser. The pay page now speaks plainly."],
      ["10:41", "d2bbedf", "Hosted settlement", "Testnet payments and refunds finish through the site itself. No computer of ours has to be on."],
      ["10:26", "a81271b", "Open to any business, on testnet", "A factory opens a separate contract for each business, each with its own deposit addresses."],
      ["09:34", "cc427a3", "Paid by W address on mainnet", "A plain 1 USDC transfer with no memo, credited automatically 10 seconds later. The Pay page now blocks a second payment while the first is being credited."],
      ["09:29", "d832e6e", "Send to a W address from a wallet", "Also fixed: wallet links on mainnet named the testnet USDC issuer. The relayer re-reads recent blocks, so a lagging node can't hide a payment."],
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
