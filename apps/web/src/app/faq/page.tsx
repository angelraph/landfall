import type { Metadata } from "next";
import Link from "next/link";
import { Container, PageHero } from "@/components/ui";
import { REPO_URL } from "@/lib/config";

export const metadata: Metadata = {
  title: "Help",
  description: "Plain answers about paying a Landfall invoice, sending one, getting your money, fees and safety.",
};

const GROUPS: { title: string; items: [string, React.ReactNode][] }[] = [
  {
    title: "New to this",
    items: [
      ["What is a digital dollar?", "It's a token called USDC, made by a company called Circle and designed to be worth one US dollar. People use it to send dollars to anyone, anywhere, in minutes."],
      ["Where do people get USDC?", "Most people buy it on an exchange, such as Coinbase or Binance, or receive it from someone else. From there they can send it to a Landfall invoice."],
      ["What are Base and Stellar?", "Two networks that digital dollars move on. Think of them as two different banks. Your customer can pay from Base, and you receive the money on Stellar."],
      ["Do I have to understand any of this to use it?", "No. If you can send a link, you can send an invoice. If you can send USDC, you can pay one. The pages tell you what to do at each step."],
      [
        "Can I try it for free?",
        <>
          Yes, and it&apos;s the best way to see what it does.{" "}
          <Link href="/try" className="text-navy-700 underline">
            Try it here
          </Link>
          . It runs in test mode with free test USDC, takes about a minute, and needs no wallet or sign-up.
        </>,
      ],
    ],
  },
  {
    title: "Paying an invoice",
    items: [
      ["Do I need an account to pay?", "Not with us. Open the link, choose where your money is, and send it from the app you already use."],
      ["Do I need to add a memo or reference?", "No. Leave that box empty. The address belongs to this one invoice, so we already know what the payment is for."],
      ["Which network do I choose?", "The one written on the payment page. For a payment from an exchange that is usually Base. If you pick a different one, the money could be lost, so check before you press send."],
      ["What if I pay too much, or pay twice?", "The extra is kept apart, and the business can't spend it. They can send it back to you. If you paid from your own wallet on Base and gave its address, it goes straight back there."],
      ["What if I pay too little?", "The invoice shows what is left. You, or anyone else, can pay the rest later."],
      ["My wallet says the address isn't valid. What now?", "Stellar addresses that start with W are new, and some wallets don't know them yet. Connect your wallet on the payment page instead, or pay from Base."],
      ["How long does it take?", "Usually about a minute after you send it. Exchanges sometimes take a few minutes to send. You can close the page: the payment finishes without it."],
    ],
  },
  {
    title: "Sending invoices",
    items: [
      ["Where does the money go?", "Into your own Landfall account on Stellar. You can withdraw it to any Stellar address whenever you like."],
      ["Can I get it into my bank?", "Not yet. That needs a licensed partner. On the test version you can practise the steps with a pretend bank, and no real account is paid."],
      ["Which Stellar wallets work?", "Varial (formerly Freighter), LOBSTR, xBull and Albedo, plus Hana, Rabet, Klever, OneKey and Bitget Wallet when they're in your browser. xBull and Albedo open as a web page, so they also work on a phone with nothing to install. To use the Varial or LOBSTR app on your phone, choose 'A wallet app on your phone'."],
      ["Do I need a wallet or a list of secret words?", "Not to try it. You can open a test account with your fingerprint or face. Keep that sign-in backed up on your device's account, because nobody can reset it."],
      ["Who can see what my invoice is for?", "Only people who have the link. The words stay inside the link and are never sent to our server. The amount is public, as it is for every USDC payment."],
      ["What happens to money you can't match?", "It waits on your Desk, marked “Not matched yet”. You decide which invoice it belongs to."],
      ["Can someone on my team help without being able to withdraw?", "Yes, though it takes some technical setup today. You can name one helper account that matches payments and sends extra money back. Only the owner can withdraw."],
      [
        "My customer says they paid, but I don't see it. What do I do?",
        <>
          Ask for the payment code (also called the transaction hash or ID), not a screenshot. Paste it into{" "}
          <Link href="/check" className="text-navy-700 underline">
            Check a payment
          </Link>
          . It tells you if the payment is real, if it was fake money, or if it went to somebody else.
        </>,
      ],
      [
        "Can I use this to prove my income?",
        <>
          You can make a link that shows the paid invoices you choose, and anyone can check it. It proves the money arrived, not who sent it, so
          some people will also ask for a contract or a bank statement.{" "}
          <Link href="/statement" className="text-navy-700 underline">
            See how it works
          </Link>
          .
        </>,
      ],
      ["Can I cancel an invoice?", "Yes, as long as nobody has paid anything towards it. On your Desk, choose it under \"Cancel an invoice\". Its link will then say it was cancelled. This can't be undone."],
    ],
  },
  {
    title: "Fees and safety",
    items: [
      ["What does Landfall charge?", "Nothing today. The customer pays the usual cost of sending money from their own app, plus about 0.02% that Circle charges to move USDC between networks."],
      ["Can Landfall take my money?", "No. Only the account's owner can withdraw. Our service can match payments and return extra money, and the owner can switch it off."],
      ["Could a payment get stuck?", "We built it so that money doesn't bounce or vanish over a wrong invoice number. If something can't be matched it's held for you. If a page is closed halfway, the payment still finishes."],
      [
        "Is it ready for real payments?",
        <>
          Partly. Real invoices have been paid and refunded, and you can{" "}
          <Link href="/verify" className="text-navy-700 underline">
            check them
          </Link>
          . Any business with a Stellar wallet can open a live account, with invoices up to $100 until an independent security review is done. Read more about{" "}
          <Link href="/security" className="text-navy-700 underline">
            safety
          </Link>
          .
        </>,
      ],
      ["Is Landfall a bank?", "No. It's open-source software. Your money sits in an account on Stellar that you control, under rules anyone can read."],
    ],
  },
];

export default function FaqPage() {
  return (
    <>
      <PageHero eyebrow="Help" strong="Questions," muted="answered plainly." />
      <Container className="mt-14 grid gap-14 lg:grid-cols-[240px_1fr]">
        <nav className="hidden h-fit space-y-1 lg:sticky lg:top-24 lg:block" aria-label="Help sections">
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
              Ask us on{" "}
              <a href={`${REPO_URL}/issues`} target="_blank" rel="noreferrer" className="text-navy-700 underline">
                GitHub
              </a>
              . If you write software, the{" "}
              <Link href="/developers" className="text-navy-700 underline">
                developer pages
              </Link>{" "}
              go deeper.
            </p>
          </div>
        </div>
      </Container>
    </>
  );
}
