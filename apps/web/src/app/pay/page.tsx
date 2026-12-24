import type { Metadata } from "next";
import { PayPanel } from "@/components/pay-panel";
import { Container, Eyebrow, TwoTone } from "@/components/ui";

export const metadata: Metadata = {
  title: "Pay an invoice",
  description: "Pay an invoice in digital dollars (USDC) from an exchange, a wallet on Base or Arbitrum, or a Stellar wallet.",
};

export default function PayPage() {
  return (
    <section className="bg-gradient-to-b from-mist/70 to-white">
      <Container className="pb-8 pt-12 sm:pt-16">
        <Eyebrow>Pay</Eyebrow>
        <TwoTone
          as="h1"
          className="mt-4 text-[34px] sm:text-[46px]"
          strong="Pay an invoice."
          muted="From wherever your dollars are."
        />
        <div className="mt-10">
          <PayPanel />
        </div>
      </Container>
    </section>
  );
}
