import type { Metadata } from "next";
import Link from "next/link";
import { CodeBlock } from "@/components/code-block";
import { Reveal } from "@/components/reveal";
import { ArrowRight, ButtonLink, Check, Container, PageHero } from "@/components/ui";
import { REPO_URL, VIDEO_ID } from "@/lib/config";

export const metadata: Metadata = {
  title: "For judges",
  description: "Check Landfall in three minutes: use it with no wallet, see the same journey with real USDC on mainnet, and run it from a fresh clone.",
};

const RUN = `git clone ${REPO_URL} && cd landfall
npm run demo          # Base to Stellar and back, with links
npm run demo:agents   # two assistants pay each other with x402
npm run shop          # an example shop, http://localhost:4100`;

const TRY = [
  ["Create an invoice", "Type a business name and what it is for. This opens a real contract on Stellar's testnet."],
  ["Pay as a customer", "Test dollars leave Base as a plain transfer. The invoice usually turns Paid in 15 to 30 seconds."],
  ["Send back the extra", "It returns to the address that paid, on Base."],
];

const MAINNET: [string, string, string][] = [
  ["A payer sends 1.10 USDC on Base for a 1.00 invoice, by plain transfer", "Base", "https://basescan.org/tx/0xd5e062ffeedbab17aa236e5532cd28db05cc3793f7686d84c538ea332043e9ab"],
  ["Stellar records the invoice as paid, 25 seconds later", "Stellar", "https://stellar.expert/explorer/public/tx/46c478a591307ab2c427104c8be450dfbc27c40347781f0f3d5ffd4ee061019d"],
  ["The business returns the extra 0.099857", "Stellar", "https://stellar.expert/explorer/public/tx/4cf9a05e493ee8e9173c4dd376cddea7cbf7fc55709161592e4377058eda8ebd"],
  ["It arrives back in the payer's wallet", "Base", "https://basescan.org/tx/0x099b1bb78462b2395055703b936f522f809653163fba7e65dd089c229742cbef"],
  ["A second invoice is paid by a plain Stellar transfer to its own address, no memo", "Stellar", "https://stellar.expert/explorer/public/tx/9bc6d311dd5f5362dd2313a9c7de74ebb121a86bb48ee8b23539643a0baaf932"],
  ["A third invoice, settled by the hosted service with our own relayer switched off: paid 16 seconds after the money was sent", "Stellar", "https://stellar.expert/explorer/public/tx/4a594e433fca8933a86a8189abfd000c618e5e3a2c3b7b8fa2b1ee6c77e53c79"],
  ["GitHub rebuilds the contract from this source and gets the mainnet one, byte for byte", "GitHub", `${REPO_URL}/actions/workflows/ci.yml`],
];

const NEW: [string, string, string, string][] = [
  ["Each invoice is an address", "A muxed contract address on Stellar (CAP-84, Protocol 30), and one computed address on Base and Arbitrum. No memo, no wallet to connect.", "DepotFactoryV4.sol", "contracts/evm-depot/src/DepotFactoryV4.sol"],
  ["Settling is reconciling", "Landfall is the receiver and the only allowed caller of Circle's message, which carries the invoice number. One transaction mints the money and marks the invoice.", "settle_cctp", "contracts/landfall/src/lib.rs"],
  ["Refunds cross networks", "The way back arrives with the payment. The business can't withdraw extra money, only return it.", "refund_cctp", "contracts/landfall/src/lib.rs"],
  ["Software can pay the same invoice", "A standard x402 payment becomes a paid invoice in one transaction. It can't arrive without its invoice or be used twice.", "agent-pay", "contracts/agent-pay/src/lib.rs"],
];

const WHERE: [string, string, string][] = [
  ["Invoices, W addresses, payment from Base, refund to Base", "Yes", "Yes"],
  ["Payment from Arbitrum", "No", "Yes"],
  ["Any business can open its own account", "Yes, with a Stellar wallet. Early access: invoices from $1 to $100", "Yes, with a passkey or no wallet at all"],
  ["/try and passkey sign-up", "No", "Yes"],
  ["Settling with nobody's computer on", "Yes: hosted since 24 December", "Yes: hosted, with a sweep for closed pages"],
  ["AI assistants and x402", "No", "Yes"],
  ["Bank cash-out", "No", "Stellar's public test anchor, no real bank"],
];

const NOT_DONE = [
  "No independent audit, so the site keeps live invoices to $100. The contract itself has no such limit.",
  "Mainnet opened to other businesses on 25 December. On 29 December a tester, Ifeanyi studio, opened one from the Varial app on their phone, by their account, and made a $1 invoice. One of their customers, they say, paid it from Base, and it was credited on Stellar 22 seconds later. The business then withdrew its $1 to its own wallet, again on the phone. That is one small payment, not a customer base.",
  "A real bank payout needs a licensed anchor and an agreement with it.",
  "Passkey sign-up was tested with Chrome's virtual authenticator. One tester reports it worked on a phone; we haven't tried a range of phones. A lost passkey that isn't synced can't be recovered.",
  "Crediting a plain Stellar transfer relies on the operator, which can't withdraw.",
  "Amounts are public, as they are for every USDC transfer. What an invoice is for is not.",
];

const H2 = ({ children }: { children: string }) => <h2 className="headline text-[28px] text-ink sm:text-[34px]">{children}</h2>;

export default function JudgePage() {
  return (
    <>
      <PageHero eyebrow="For judges" strong="Check it yourself" muted="in three minutes.">
        <div className="flex flex-wrap gap-3">
          <ButtonLink href="/try">
            Start with no wallet <ArrowRight />
          </ButtonLink>
          <ButtonLink href="/challenge" variant="secondary">
            Try to steal the money
          </ButtonLink>
          <ButtonLink href="/verify" variant="secondary">
            Verify every claim
          </ButtonLink>
          <ButtonLink href={`https://youtu.be/${VIDEO_ID}`} variant="secondary">
            Watch the video
          </ButtonLink>
        </div>
      </PageHero>

      <Container className="mt-16">
        <H2>1. Use it</H2>
        <ol className="mt-8 grid gap-4 md:grid-cols-3">
          {TRY.map(([t, d], i) => (
            <li key={t}>
              <Reveal delay={i * 70} className="h-full">
                <div className="h-full rounded-3xl border border-line bg-white p-6">
                  <span className="grid h-8 w-8 place-items-center rounded-full bg-ink text-[13px] font-medium text-white">{i + 1}</span>
                  <h3 className="mt-5 text-[17px] font-semibold text-ink">{t}</h3>
                  <p className="mt-1.5 text-[14.5px] leading-relaxed text-slate">{d}</p>
                </div>
              </Reveal>
            </li>
          ))}
        </ol>
      </Container>

      <Container className="mt-20">
        <H2>2. See that it happened with real USDC</H2>
        <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-slate">24 December, on mainnet. Each line opens its public record.</p>
        <ul className="mt-8 divide-y divide-line overflow-hidden rounded-3xl border border-line bg-white">
          {MAINNET.map(([t, chain, href]) => (
            <li key={href}>
              <a href={href} target="_blank" rel="noreferrer" className="flex items-center gap-4 px-5 py-4 transition-colors hover:bg-mist sm:px-6">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-teal/12 text-[#078a71]">
                  <Check />
                </span>
                <span className="min-w-0 flex-1 text-[15px] text-ink">{t}</span>
                <span className="shrink-0 text-[13px] text-navy-700">{chain} ↗</span>
              </a>
            </li>
          ))}
        </ul>
        <p className="mt-5 max-w-2xl text-[15px] leading-relaxed text-slate">
          That contract still holds real USDC.{" "}
          <Link href="/challenge" className="text-navy-700 underline">
            Try to take it
          </Link>
          : seven attacks, answered by the live contract, with no wallet. Then{" "}
          <Link href="/check" className="text-navy-700 underline">
            check a payment
          </Link>{" "}
          yourself: a real one, a counterfeit token we sent to one of our own test invoices, and one that went to someone else. A{" "}
          <Link href="/statement" className="text-navy-700 underline">
            proof of income
          </Link>{" "}
          is checked the same way, by the reader&apos;s browser.
        </p>
      </Container>

      <Container className="mt-20 grid gap-10 lg:grid-cols-[1fr_1.2fr] lg:items-center">
        <div>
          <H2>3. Run it</H2>
          <p className="mt-3 text-[15px] leading-relaxed text-slate">
            Node 20 or newer. No keys and no configuration. The first run installs packages, which can take a few minutes; after that the first demo takes about a
            minute and prints a link for each transaction.
          </p>
          <p className="mt-3 text-[14px] text-slate">
            Tests and layout are in the{" "}
            <a className="text-navy-700 underline" href={`${REPO_URL}#run-the-tests`}>
              README
            </a>
            .
          </p>
        </div>
        <CodeBlock title="Terminal">{RUN}</CodeBlock>
      </Container>

      <Container className="mt-20">
        <H2>What is new here</H2>
        <div className="mt-8 grid gap-4 md:grid-cols-2">
          {NEW.map(([t, d, name, path], i) => (
            <Reveal key={t} delay={(i % 2) * 70}>
              <div className="flex h-full flex-col rounded-3xl border border-line bg-white p-6">
                <h3 className="text-[17px] font-semibold text-ink">{t}</h3>
                <p className="mt-1.5 text-[14.5px] leading-relaxed text-slate">{d}</p>
                <a href={`${REPO_URL}/blob/main/${path}`} target="_blank" rel="noreferrer" className="mt-auto pt-4 font-mono text-[12.5px] text-navy-700 hover:underline">
                  {name} ↗
                </a>
              </div>
            </Reveal>
          ))}
        </div>
      </Container>

      <Container className="mt-20">
        <H2>Which parts run where</H2>
        <div tabIndex={0} role="region" aria-label="Which parts run where" className="mt-8 overflow-x-auto rounded-3xl border border-line">
          <table className="w-full min-w-[620px] border-collapse text-left text-[14.5px]">
            <thead>
              <tr className="bg-mist text-[13px] text-slate">
                <th scope="col" className="p-4 font-medium sm:px-6">Part</th>
                <th scope="col" className="p-4 font-medium">Mainnet</th>
                <th scope="col" className="p-4 font-medium">Testnet</th>
              </tr>
            </thead>
            <tbody>
              {WHERE.map(([part, main, test]) => (
                <tr key={part} className="border-t border-line align-top">
                  <th scope="row" className="p-4 font-medium text-ink sm:px-6">{part}</th>
                  <td className="p-4 text-slate">{main}</td>
                  <td className="p-4 text-slate">{test}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Container>

      <Container className="mt-20">
        <div className="rounded-3xl border border-line p-7 sm:p-9">
          <h2 className="headline text-[26px] text-ink">What isn&apos;t done</h2>
          <ul className="mt-6 grid gap-3 text-[14.5px] leading-relaxed text-slate md:grid-cols-2 md:gap-x-10">
            {NOT_DONE.map((x) => (
              <li key={x} className="flex gap-3">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-amber" />
                {x}
              </li>
            ))}
          </ul>
          <p className="mt-6 text-[14px] text-slate">
            More on what is enforced and what is trusted:{" "}
            <Link href="/security" className="text-navy-700 underline">
              security
            </Link>
            .
          </p>
        </div>
      </Container>
    </>
  );
}
