import type { Metadata } from "next";
import Link from "next/link";
import { Reveal } from "@/components/reveal";
import { Technical } from "@/components/technical";
import { ArrowRight, ButtonLink, Container, Eyebrow, PageHero, TwoTone } from "@/components/ui";
import { Video } from "@/components/video";

export const metadata: Metadata = {
  title: "How it works",
  description: "From sending a link to having the money: how a Landfall invoice gets paid, matched and refunded, in plain words.",
};

const PLAIN: [string, string, string, string][] = [
  ["Write the invoice", "Type your business name, what the work was and the price. Landfall gives you a payment link.", "You", "Website design, $250"],
  ["Send the link", "Paste it into an email or a chat. Your customer opens it on any phone or computer, with nothing to install and no account to make.", "You", "“Hi Sam, here's the invoice for the website.”"],
  ["Your customer pays", "The page asks one question: where is your money? Then it shows how much to send and where. They send it from the app they already use.", "Your customer", "Sent from Coinbase, on Base"],
  ["The invoice marks itself paid", "Every invoice has its own payment address, so the money can only mean one thing. You see it on your Desk, usually within a minute.", "Automatic", "Website design: Paid"],
  ["Extra money goes back", "If they sent too much, the extra is kept apart from yours. You press one button to return it.", "You, one click", "$5.00 sent back"],
  ["Take your money", "What your invoices earned is yours to withdraw whenever you like. Only you can do it.", "You", "$250.00 to your wallet"],
];

const WORDS: [string, string][] = [
  ["Digital dollars (USDC)", "A digital token designed to be worth one US dollar. It's made by a company called Circle and can be bought on most exchanges."],
  ["Network", "The system the money moves on. Base and Stellar are two of them. Think of two banks: the dollars are the same, but they sit in different places."],
  ["Wallet", "An app that holds digital dollars, such as MetaMask or Lobstr. It's to digital money what a banking app is to your bank account."],
  ["Exchange", "A company where people buy and sell digital money, such as Coinbase or Binance."],
];

const STEPS = [
  {
    n: "01",
    t: "Issue the invoice on Stellar",
    d: "The business calls create_invoice with an amount, a due date and a hashed reference. The invoice is a record inside the Landfall contract, with a status of Open.",
    code: "create_invoice(amount: 250_0000000, due, reference) → 1",
  },
  {
    n: "02",
    t: "Share one link",
    d: "The pay page shows three ways in: the invoice's own W address for Stellar wallets and exchanges, a one-signature wallet payment, and the CCTP details for other chains.",
    code: "landfall-tau.vercel.app/pay?id=1",
  },
  {
    n: "03",
    t: "The money lands",
    d: "Every route ends in the same contract. A CCTP message is settled by settle_cctp, a W transfer is attributed by its muxed id, and a wallet payment calls pay directly.",
    code: "settle_cctp(message, attestation) → Some(1)",
  },
  {
    n: "04",
    t: "The invoice reconciles itself",
    d: "Each credit is applied up to the amount due. Anything beyond it becomes surplus. The status moves Open → Partial → Paid or Overpaid, and an event records the source and reference.",
    code: "PaymentCredited { id: 1, source: Cctp, applied, surplus, status }",
  },
  {
    n: "05",
    t: "Refund to where it came from",
    d: "Surplus can be refunded on Stellar, or burned through CCTP back to the payer's address on their own chain, using the refund route the payment carried.",
    code: "refund_cctp(by, id: 1, max_fee) → 30_000000",
  },
  {
    n: "06",
    t: "Withdraw what is yours",
    d: "Applied funds become available to the owner. Surplus is held back for refunds, and unassigned money can't be withdrawn until it is matched.",
    code: "withdraw(to, amount)  // only ≤ available",
  },
];

export default function HowItWorks() {
  return (
    <>
      <PageHero eyebrow="How it works" strong="Send a link. Get paid." muted="Know exactly what it was for." />

      <Container className="mt-16">
        <ol className="grid gap-4">
          {PLAIN.map(([t, d, who, example], i) => (
            <Reveal as="li" key={t} delay={i * 50}>
              <div className="grid gap-5 rounded-3xl border border-line bg-white p-6 sm:p-8 md:grid-cols-[56px_1.4fr_1fr] md:items-center">
                <span className="grid h-10 w-10 place-items-center rounded-full bg-ink text-[15px] font-medium text-white">{i + 1}</span>
                <div>
                  <h2 className="text-[21px] font-semibold tracking-tight text-ink">{t}</h2>
                  <p className="mt-2 text-[15.5px] leading-relaxed text-slate">{d}</p>
                </div>
                <div className="rounded-2xl bg-mist p-4 sm:p-5">
                  <p className="text-[12.5px] font-medium text-navy-700">{who}</p>
                  <p className="mt-1 text-[15px] font-medium text-ink">{example}</p>
                </div>
              </div>
            </Reveal>
          ))}
        </ol>
        <div className="mt-10 flex flex-col gap-3 sm:flex-row">
          <ButtonLink href="/try">
            Try it with test money <ArrowRight />
          </ButtonLink>
          <ButtonLink href="/pay?id=2&net=testnet" variant="secondary">
            See what a customer sees
          </ButtonLink>
        </div>
      </Container>

      <Container className="mt-24">
        <Video />
      </Container>

      <Container className="mt-24">
        <h2 className="headline text-[28px] text-ink sm:text-[34px]">Four words worth knowing</h2>
        <dl className="mt-8 grid gap-x-12 gap-y-8 md:grid-cols-2">
          {WORDS.map(([t, d]) => (
            <div key={t} className="border-t border-line pt-5">
              <dt className="text-[17px] font-semibold text-ink">{t}</dt>
              <dd className="mt-1.5 text-[15.5px] leading-relaxed text-slate">{d}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-8 text-[15px] text-slate">
          Something else on your mind? The{" "}
          <Link href="/faq" className="text-navy-700 underline">
            help page
          </Link>{" "}
          probably covers it.
        </p>
      </Container>

      <Technical id="technical" hint="For developers and judges: the contract calls behind each step, the address format and the Circle CCTP checks.">
        <ol className="relative grid gap-4">
          {STEPS.map((s, i) => (
            <Reveal as="li" key={s.n} delay={i * 50}>
              <div className="grid gap-5 rounded-3xl border border-line bg-white p-6 sm:p-8 md:grid-cols-[80px_1fr_1.1fr] md:items-center">
                <span className="font-mono text-[28px] font-medium text-slate-light">{s.n}</span>
                <div>
                  <h2 className="text-[21px] font-semibold tracking-tight text-ink">{s.t}</h2>
                  <p className="mt-2 text-[15px] leading-relaxed text-slate">{s.d}</p>
                </div>
                <pre className="overflow-x-auto rounded-2xl bg-navy-950 p-4 font-mono text-[12.5px] leading-relaxed text-teal">
                  {s.code}
                </pre>
              </div>
            </Reveal>
          ))}
        </ol>

      <section id="w-addresses" className="mt-16 scroll-mt-24">
        <div className="grid gap-12 lg:grid-cols-2 lg:items-center">
          <Reveal>
            <Eyebrow>Protocol 30 · CAP-84</Eyebrow>
            <TwoTone
              className="mt-5 text-[32px] sm:text-[42px]"
              strong="An address per invoice,"
              muted="without a new account per invoice."
            />
            <p className="mt-6 text-[16px] leading-relaxed text-slate">
              Stellar&apos;s Protocol 30 added muxed contract addresses. A W address is a contract address plus a 64-bit id. Landfall uses
              the invoice number as that id, so <strong className="font-medium text-ink">each invoice gets its own pay-in address</strong>{" "}
              while every dollar lands in one contract.
            </p>
            <p className="mt-4 text-[16px] leading-relaxed text-slate">
              The USDC transfer event carries the id as <code className="font-mono text-[14px]">to_muxed_id</code>. That is how a plain
              transfer from an exchange is matched to the right invoice, with no memo field to forget.
            </p>
          </Reveal>
          <Reveal delay={100}>
            <div className="rounded-3xl bg-navy-950 p-6 font-mono text-[12.5px] leading-relaxed text-white/80 sm:p-8">
              <p className="text-white/40">{"// Landfall contract"}</p>
              <p className="break-all text-white">CCUW74VF…YM4SO</p>
              <p className="mt-4 text-white/40">{"// + invoice id 1 → W address"}</p>
              <p className="break-all text-teal">WCUW74VFMZNN52XYMT6GFK24S5FATTFRKSRM2M4FUK5YWZUJRTPYMAAAAAAAAAAAAHGQS</p>
              <p className="mt-4 text-white/40">{"// USDC transfer event on testnet"}</p>
              <p>
                {"{ amount: 2500000000, "}
                <span className="text-teal">to_muxed_id: 1</span>
                {" }"}
              </p>
              <p className="mt-4 text-white/40">{"// tx 8aef0fdd…cd6a3 → invoice #1 Paid"}</p>
            </div>
          </Reveal>
        </div>
      </section>

      <section className="mt-16">
        <div className="grid gap-12 lg:grid-cols-2 lg:items-center">
          <Reveal className="order-2 lg:order-1">
            <div className="overflow-hidden rounded-3xl border border-line">
              {[
                ["Header · destinationDomain", "27 (Stellar)"],
                ["Header · destinationCaller", "Landfall contract"],
                ["Body · mintRecipient", "Landfall contract"],
                ["Body · hookData", "LANDFALL · v1 · invoice id · refund route"],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 border-t border-line px-5 py-4 first:border-t-0">
                  <span className="font-mono text-[12.5px] text-slate">{k}</span>
                  <span className="text-right text-[14px] font-medium text-ink">{v}</span>
                </div>
              ))}
            </div>
          </Reveal>
          <Reveal className="order-1 lg:order-2" delay={80}>
            <Eyebrow>Circle CCTP v2</Eyebrow>
            <TwoTone
              className="mt-5 text-[32px] sm:text-[42px]"
              strong="Cross-chain without a bridge you have to trust."
              muted="Native USDC is burned on one chain and minted on Stellar."
            />
            <p className="mt-6 text-[16px] leading-relaxed text-slate">
              Before calling Circle, Landfall checks the message&apos;s destination domain, destination caller and mint recipient.
              Then it calls <code className="font-mono text-[14px]">receive_message</code> itself. It credits the amount it actually received,
              measured as its own balance change, so Circle&apos;s fee and the 6 → 7 decimal conversion can&apos;t cause errors.
            </p>
          </Reveal>
        </div>
      </section>

        <ButtonLink href="/developers" className="mt-12">
          Contract reference <ArrowRight />
        </ButtonLink>
      </Technical>
    </>
  );
}
