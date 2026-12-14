import type { Metadata } from "next";
import { Receipt } from "@/components/receipt";
import { Container, Eyebrow, TwoTone } from "@/components/ui";

export const metadata: Metadata = {
  title: "Receipt",
  description: "A public, verifiable Landfall receipt: invoice state and every payment, linked to the Stellar ledger.",
};

export default function ReceiptPage() {
  return (
    <section className="bg-gradient-to-b from-mist/70 to-white">
      <Container className="pb-8 pt-12 sm:pt-16">
        <Eyebrow>Receipt</Eyebrow>
        <TwoTone as="h1" className="mt-4 text-[34px] sm:text-[46px]" strong="Proof anyone can check." muted="No login needed." />
        <div className="mt-10">
          <Receipt />
        </div>
      </Container>
    </section>
  );
}
