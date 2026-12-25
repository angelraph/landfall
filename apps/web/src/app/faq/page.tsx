import type { Metadata } from "next";
import Link from "next/link";
import { Container, PageHero } from "@/components/ui";

export const metadata: Metadata = {
  title: "FAQ",
  description: "Answers about paying and issuing Landfall invoices, cross-chain USDC, W addresses, refunds, fees and security.",
};

const GROUPS: { title: string; items: [string, React.ReactNode][] }[] = [
  {
    title: "Paying an invoice",
    items: [
      [
        "Do I need a Stellar account to pay?",
        "No. If your USDC is on Base, you pay from there, and it arrives on Stellar inside the Landfall contract. Arbitrum works the same way on the test network.",
      ],
      [
        "Do I need a memo?",
        "No. Every invoice has its own W address with the invoice number built in. Send to that address, and the transfer is matched to the right invoice.",
      ],
      [
        "What if I pay too much, or pay twice?",
        "The extra becomes surplus on the invoice. It is reserved and can't be withdrawn by the business. It can be refunded to you on Stellar, or on your original chain if your payment carried a refund route.",
      ],
      [
        "What if I pay too little?",
        "The invoice shows as Partial with the remaining balance. You, or anyone, can pay the rest from any route.",
      ],
      [
        "My exchange doesn't support W addresses yet. What now?",
        "Send USDC on Base to the invoice's deposit address, use a wallet that supports Protocol 30, or connect Varial (formerly Freighter) and pay directly. Support for W addresses is spreading after the Protocol 30 upgrade.",
      ],
    ],
  },
  {
    title: "Issuing invoices",
    items: [
      [
        "Where does the money go?",
        "Into the Landfall contract on Stellar. Money applied to your invoices becomes available, and the owner can withdraw it to any Stellar address.",
      ],
      [
        "Can I cash out to my bank?",
        "On testnet you can walk through it on Desk: Stellar's public test partner plays the bank, so no real money moves. A real payout needs a licensed partner, called an anchor, which Landfall doesn't have yet.",
      ],
      [
        "Do I need a wallet or secret words?",
        "Not to try it. On testnet you can open a business with your fingerprint or face. Keep that passkey synced or on a device you won't lose, because nobody can reset it.",
      ],
      [
        "Who can see what my invoice is for?",
        "Whoever you give the link to. The words stay in the link and are never sent to our server. The blockchain keeps only a fingerprint of them, made with a random key so it can't be guessed. Amounts and addresses are public, as they are for every USDC payment.",
      ],
      [
        "What happens to money I can't match?",
        "It stays unassigned. You can see it on the Desk and attribute it to an invoice once you know which one it pays. The contract allows each payment reference to be used only once.",
      ],
      [
        "Can someone on my team work without access to the treasury?",
        "Yes. Set an operator. Operators can match payments and refund surplus, but only the owner can withdraw.",
      ],
      [
        "Can I cancel an invoice?",
        "Yes, while nothing has been paid on it. After that it has a history, so it stays on the record.",
      ],
    ],
  },
  {
    title: "Cross-chain",
    items: [
      [
        "Is this a bridge?",
        "No. Landfall uses Circle's CCTP: native USDC is burned on the source chain and minted on Stellar by Circle. There is no wrapped token and no Landfall-run liquidity pool.",
      ],
      [
        "How long does a cross-chain payment take?",
        "It depends on the source chain and the CCTP mode. Once Circle attests, settlement on Stellar is a single transaction that finalizes in about 5 seconds.",
      ],
      [
        "Who pays the fees?",
        "The payer pays their chain's gas and any CCTP fee. Stellar fees for settlement are a fraction of a cent. Landfall credits exactly what arrived, after fees.",
      ],
      [
        "Could the money get stuck?",
        "The common way CCTP funds get stuck is a wrong recipient or caller. Landfall prevents it by being both, and by never reverting on a bad invoice number: unmatched money is kept as unassigned instead.",
      ],
    ],
  },
  {
    title: "Trust & status",
    items: [
      [
        "Is it live?",
        <>
          Yes. Landfall is live on Stellar mainnet and testnet. A real invoice has been paid from Base and its overpayment refunded there. You can check the transactions on the{" "}
          <Link href="/verify" className="text-navy-700 underline">
            verify page
          </Link>
          . Mainnet is in beta: an independent audit has not been completed, so we recommend modest amounts.
        </>,
      ],
      [
        "Has it been audited?",
        <>
          Not yet. Until an independent audit is completed, we recommend modest amounts on mainnet. The{" "}
          <Link href="/security" className="text-navy-700 underline">
            trust model
          </Link>{" "}
          explains what the contract enforces and what it relies on.
        </>,
      ],
      [
        "Is Landfall a bank or custodian?",
        "No. Landfall is open-source software. Funds sit in a smart contract whose rules are public, controlled by the business that owns it.",
      ],
    ],
  },
];

export default function FaqPage() {
  return (
    <>
      <PageHero eyebrow="FAQ" strong="Questions," muted="answered plainly." />
      <Container className="mt-14 grid gap-14 lg:grid-cols-[240px_1fr]">
        <nav className="hidden h-fit space-y-1 lg:sticky lg:top-24 lg:block" aria-label="FAQ sections">
          {GROUPS.map((g) => (
            <a
              key={g.title}
              href={`#${g.title.toLowerCase().replace(/[^a-z]+/g, "-")}`}
              className="block rounded-lg px-3 py-1.5 text-[14px] text-slate hover:bg-mist hover:text-ink"
            >
              {g.title}
            </a>
          ))}
        </nav>
        <div className="space-y-14">
          {GROUPS.map((g) => (
            <section key={g.title} id={g.title.toLowerCase().replace(/[^a-z]+/g, "-")} className="scroll-mt-24">
              <h2 className="text-[13px] font-medium uppercase tracking-[0.14em] text-slate">{g.title}</h2>
              <div className="mt-4 divide-y divide-line border-y border-line">
                {g.items.map(([q, a]) => (
                  <details key={q} className="group py-1">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-4 text-[16.5px] font-medium text-ink [&::-webkit-details-marker]:hidden">
                      {q}
                      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-line text-slate transition-transform duration-300 group-open:rotate-45">
                        +
                      </span>
                    </summary>
                    <div className="pb-5 pr-12 text-[15px] leading-relaxed text-slate">{a}</div>
                  </details>
                ))}
              </div>
            </section>
          ))}
          <div className="rounded-3xl bg-mist p-7">
            <p className="text-[16px] font-medium text-ink">Still have a question?</p>
            <p className="mt-1 text-[14.5px] text-slate">
              Read the{" "}
              <Link href="/developers" className="text-navy-700 underline">
                developer docs
              </Link>{" "}
              or open an issue on GitHub.
            </p>
          </div>
        </div>
      </Container>
    </>
  );
}
