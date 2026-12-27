import type { Metadata } from "next";
import { Reveal } from "@/components/reveal";
import { Technical } from "@/components/technical";
import { ArrowRight, ButtonLink, Check, Container, PageHero } from "@/components/ui";

export const metadata: Metadata = {
  title: "Safety",
  description: "Who can move your money, what happens when something goes wrong, and what we haven't done yet, in plain words.",
};

const ENFORCED = [
  ["The CCTP message is really for Landfall", "Before calling Circle, the contract checks the destination domain (27), the destination caller and the mint recipient. A message meant for anyone else is rejected."],
  ["Only USDC that arrived is credited", "Landfall credits its measured USDC balance change, not the amount the message claims."],
  ["No double credit", "Circle's transmitter rejects a replayed nonce. Every attribute() reference is stored and can be used only once."],
  ["Owner funds and customer funds are separate", "Withdrawals are capped at available, which is money applied to invoices. Surplus and unassigned money cannot be withdrawn."],
  ["No funds stranded by bad input", "An unknown invoice, a void invoice or bad hook data never reverts a CCTP settlement. The money is kept as unassigned and can be matched later."],
  ["State before calls", "Refunds update invoice state before the external CCTP burn, and burns are rounded down to CCTP's 6-decimal units."],
];

const TRUSTED = [
  ["Circle", "USDC, CCTP attestations and minting are Circle's. If Circle stops attesting, cross-chain payments stop; Stellar payments keep working."],
  ["Owner and operator keys", "The operator can attribute unassigned money and refund surplus, but cannot withdraw. The operator is our hosted service, and the owner can remove it."],
  ["Our hosted service", "It pays network fees and moves payments along. It can match unassigned money and return extra money, so a leaked key could send extra money to the wrong place. It can't withdraw or create invoices."],
  ["Your passkey", "Approves every action as the owner, on your device. There is no recovery if it is lost, so keep it synced."],
  ["The attribution step", "Matching a W-address transfer to an invoice is an operator action, limited to money that is really unassigned and to one use per reference. Anyone can verify it against the transfer event."],
];

const LIMITS = [
  "The contracts have not been independently audited. Until they are, this site makes mainnet invoices from $1 to $100. The contract itself has no such limit.",
  "CCTP refunds need a refund route in the hook. Payments without one can only be refunded on Stellar.",
  "Amounts below CCTP's 6-decimal unit (dust under 0.000001 USDC) stay on Stellar.",
  "Amounts and addresses are public, as they are for every USDC transfer. What an invoice is for stays in its link.",
  "Testnet and mainnet are separate deployments with separate addresses; check the network badge.",
];

const PLAIN: [string, string][] = [
  ["Can Landfall take my money?", "No. Only the owner of the account can withdraw. Our service can match payments and send extra money back, and you can switch it off."],
  ["What if a customer sends too much?", "The extra is kept apart. Nobody can withdraw it, including you. It can only go back."],
  ["What if we can't tell what a payment is for?", "It's held safely and shown on your Desk. You match it to an invoice when you know."],
  ["Can one payment be counted twice?", "No. Each payment can be used once, and the contract itself refuses the second try."],
  ["What if your website goes down?", "The money isn't kept on our website. It sits in your own account on Stellar, which keeps working without us."],
  ["Who can see my invoices?", "The amount is public, as it is for every USDC payment. What the invoice is for is only visible to people who have the link."],
];

const CARE: [string, string][] = [
  ["Send USDC only, on the network shown", "Any other coin, or the wrong network, could be lost. The payment page says exactly which one to use."],
  ["Don't lose your sign-in", "If you use a fingerprint or face, keep it synced to your Google, Apple or password manager account. Nobody can reset it for you, not even us."],
  ["Keep amounts modest for now", "Landfall is in beta. An independent security review hasn't been done yet, so live invoices made here can be $100 at most."],
];

export default function SecurityPage() {
  return (
    <>
      <PageHero eyebrow="Safety" strong="Who can touch your money?" muted="A straight answer to every version of that question.">
        <ButtonLink href="/challenge">
          Try to steal it yourself <ArrowRight />
        </ButtonLink>
      </PageHero>

      <Container className="mt-16">
        <div className="grid gap-4 md:grid-cols-2">
          {PLAIN.map(([t, d], i) => (
            <Reveal key={t} delay={(i % 2) * 70}>
              <div className="h-full rounded-3xl border border-line bg-white p-6 sm:p-7">
                <h2 className="text-[19px] font-semibold tracking-tight text-ink">{t}</h2>
                <p className="mt-2 text-[15.5px] leading-relaxed text-slate">{d}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </Container>

      <Container className="mt-20">
        <div className="rounded-3xl bg-navy-950 p-7 text-white sm:p-10">
          <h2 className="headline text-[26px] sm:text-[32px]">What to be careful with</h2>
          <div className="mt-8 grid gap-8 md:grid-cols-3">
            {CARE.map(([t, d]) => (
              <div key={t} className="border-t border-white/15 pt-5">
                <h3 className="text-[16.5px] font-semibold">{t}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-white/65">{d}</p>
              </div>
            ))}
          </div>
        </div>
      </Container>

      <Technical id="technical" hint="For developers and judges: what the contract enforces, what it trusts, what is tested, and its known limits.">
        <div>
        <h2 className="headline text-[28px] text-ink sm:text-[34px]">Enforced by the contract</h2>
        <div className="mt-8 grid gap-4 md:grid-cols-2">
          {ENFORCED.map(([t, d], i) => (
            <Reveal key={t} delay={(i % 2) * 70}>
              <div className="flex h-full gap-4 rounded-3xl border border-line bg-white p-6">
                <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-teal/12 text-[#078a71]">
                  <Check />
                </span>
                <div>
                  <h3 className="text-[16.5px] font-semibold text-ink">{t}</h3>
                  <p className="mt-1.5 text-[14.5px] leading-relaxed text-slate">{d}</p>
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </div>

      <div className="mt-16">
        <h2 className="headline text-[28px] text-ink sm:text-[34px]">What you trust</h2>
        <div className="mt-8 overflow-hidden rounded-3xl border border-line">
          {TRUSTED.map(([t, d]) => (
            <div key={t} className="grid gap-2 border-t border-line p-6 first:border-t-0 md:grid-cols-[240px_1fr]">
              <h3 className="text-[16px] font-semibold text-ink">{t}</h3>
              <p className="text-[14.5px] leading-relaxed text-slate">{d}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-16 grid gap-6 lg:grid-cols-2">
        <div className="rounded-3xl bg-navy-950 p-7 text-white sm:p-9">
          <h2 className="headline text-[26px]">Tested</h2>
          <ul className="mt-6 space-y-3 text-[14.5px] text-white/75">
            {[
              "23 tests of the invoice contract: every payment route, every error, auth for every role",
              "GitHub rebuilds the source on every push and checks it is byte for byte the contract on mainnet",
              "24 more for opening accounts, passkeys and x402 payments, and 31 for the contracts on other chains",
              "Mock Circle transmitter and token messenger with real fee, decimal and replay rules",
              "200-step randomized invariant: balance ≥ available + held, and received = applied + surplus + refunded",
              "Clippy clean; release build 21.5 KB",
              "Live testnet runs: direct pay, part pay, W-address transfer, attribution, replay rejection, and a Base Sepolia → Stellar → Base Sepolia CCTP round trip with refund",
            ].map((x) => (
              <li key={x} className="flex gap-3">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-teal" />
                {x}
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-3xl border border-line p-7 sm:p-9">
          <h2 className="headline text-[26px] text-ink">Known limits</h2>
          <ul className="mt-6 space-y-3 text-[14.5px] leading-relaxed text-slate">
            {LIMITS.map((x) => (
              <li key={x} className="flex gap-3">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-amber" />
                {x}
              </li>
            ))}
          </ul>
          <p className="mt-6 text-[13.5px] text-slate">
            Found an issue? Open a private security advisory on the GitHub repository.
          </p>
        </div>
      </div>
      </Technical>
    </>
  );
}
