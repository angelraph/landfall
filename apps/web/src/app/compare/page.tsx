import type { Metadata } from "next";
import { Reveal } from "@/components/reveal";
import { ArrowRight, ButtonLink, Check, Container, PageHero } from "@/components/ui";

export const metadata: Metadata = {
  title: "Compare",
  description: "Memos, muxed addresses, plain CCTP and Landfall side by side, including when you don't need Landfall.",
};

type Mark = "yes" | "part" | "no";
const COLS = ["Memo", "Muxed address (M or W)", "Plain CCTP transfer", "Landfall"];
/** Landfall first, so it is on screen on a phone before any swiping. */
const ORDER = [3, 0, 1, 2];
const ROWS: [string, [Mark, string][]][] = [
  ["Payer can't forget the invoice number", [["no", "Typed by hand"], ["yes", "Built into the address"], ["no", "Nothing carries it"], ["yes", "Built into every address"]]],
  ["Can be paid from another chain", [["no", "Stellar only"], ["no", "Stellar only"], ["yes", "Any CCTP chain"], ["yes", "A plain send on Base or Arbitrum, or CCTP"]]],
  ["Payer only needs to send USDC", [["part", "Plus the memo"], ["yes", "If the wallet supports it"], ["no", "Approve, then burn"], ["yes", "To a deposit address"]]],
  ["Part payments and overpayments tracked on-chain", [["no", "In your own database"], ["no", "In your own database"], ["no", "In your own database"], ["yes", "In the contract"]]],
  ["Overpayment can go back to the chain it came from", [["no", "Manual"], ["no", "Manual"], ["no", "Manual"], ["yes", "One call, with a refund route"]]],
  ["Anyone can check an invoice's status", [["no", "Ask the merchant"], ["no", "Ask the merchant"], ["no", "Ask the merchant"], ["yes", "Read it from the chain"]]],
  ["Works without a smart contract of your own", [["yes", "Any account"], ["part", "M yes, W no"], ["yes", "Any account"], ["no", "One contract per business"]]],
  ["Works without running a service", [["part", "Something must match memos"], ["part", "Something must read the ids"], ["part", "Someone must submit the mint"], ["part", "Direct pay yes. We run the rest on testnet; on your own you'd run our open-source one"]]],
];

const SKIP = [
  ["All your payers are on Stellar and always include the memo", "A memo costs nothing and works with wallets today. Keep it."],
  ["You need an independently audited contract now", "Landfall has not been audited yet. Its limits are listed on the security page."],
  ["You take payments in something other than USDC", "Each Landfall contract is set up for one token, and the cross-chain routes are USDC only."],
];

function Dot({ m }: { m: Mark }) {
  if (m === "yes")
    return (
      <span role="img" aria-label="Yes" className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-teal/15 text-[#078a71]">
        <Check className="h-3 w-3" />
      </span>
    );
  return (
    <span
      role="img"
      aria-label={m === "part" ? "Partly" : "No"}
      className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-[12px] font-semibold ${m === "part" ? "bg-amber/15 text-[#9a6210]" : "bg-mist text-slate"}`}
    >
      {m === "part" ? "~" : "-"}
    </span>
  );
}

export default function ComparePage() {
  return (
    <>
      <PageHero eyebrow="For developers" strong="Four ways to know what a payment is for." muted="Only one of them works across networks." />

      <Container className="mt-14">
        <p className="mb-3 text-[13px] text-slate lg:hidden">Swipe the table to see every column.</p>
        <div tabIndex={0} role="region" aria-label="Comparison table" className="overflow-x-auto rounded-3xl border border-line">
          <table className="w-full min-w-[920px] border-collapse text-left">
            <thead>
              <tr className="text-[13.5px]">
                <th scope="col" className="sticky left-0 z-10 w-[150px] bg-mist p-4 font-medium text-slate sm:w-[250px] sm:p-5">
                  What you need
                </th>
                {ORDER.map((i) => COLS[i]).map((c) => (
                  <th key={c} scope="col" className={`p-4 font-semibold sm:p-5 ${c === "Landfall" ? "bg-ink text-white" : "bg-mist text-ink"}`}>
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ROWS.map(([need, cells]) => (
                <tr key={need} className="border-t border-line align-top">
                  <th scope="row" className="sticky left-0 z-10 bg-white p-4 text-[13.5px] font-medium leading-snug text-ink sm:p-5 sm:text-[14.5px]">
                    {need}
                  </th>
                  {ORDER.map((i) => [...cells[i], i] as const).map(([m, t, i]) => (
                    <td key={COLS[i]} className={`p-4 sm:p-5 ${i === 3 ? "bg-teal/[0.05]" : ""}`}>
                      <span className="flex gap-2.5 text-[13.5px] leading-snug text-slate">
                        <Dot m={m} />
                        <span className={i === 3 ? "text-ink" : ""}>{t}</span>
                      </span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-4 max-w-3xl text-[13px] leading-relaxed text-slate">
          M and W addresses are Stellar&apos;s muxed account and muxed contract addresses. “Plain CCTP” means a USDC transfer through
          Circle&apos;s protocol with no extra data. On mainnet, Landfall&apos;s deposit addresses are live on Base; Arbitrum is proven on testnet.
        </p>
      </Container>

      <Container className="mt-20">
        <h2 className="headline text-[28px] text-ink sm:text-[34px]">When you don&apos;t need Landfall</h2>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {SKIP.map(([t, d], i) => (
            <Reveal key={t} delay={i * 70}>
              <div className="h-full rounded-3xl border border-line bg-white p-6">
                <h3 className="text-[16.5px] font-semibold leading-snug text-ink">{t}</h3>
                <p className="mt-2 text-[14.5px] leading-relaxed text-slate">{d}</p>
              </div>
            </Reveal>
          ))}
        </div>
        <div className="mt-10 flex flex-wrap gap-3">
          <ButtonLink href="/verify">
            Check the claims <ArrowRight />
          </ButtonLink>
          <ButtonLink href="/integrate" variant="secondary">
            Integrate Landfall
          </ButtonLink>
        </div>
      </Container>
    </>
  );
}
