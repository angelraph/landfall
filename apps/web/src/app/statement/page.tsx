import type { Metadata } from "next";
import { Statement } from "@/components/statement";
import { Container, Eyebrow, TwoTone } from "@/components/ui";

export const metadata: Metadata = {
  title: "Proof of income",
  description: "A list of paid invoices that a landlord, bank or embassy can check for themselves, in their own browser.",
};

export default function StatementPage() {
  return (
    <section className="bg-gradient-to-b from-mist/70 to-white print:bg-none">
      <Container className="pb-8 pt-12 sm:pt-16 print:pt-0">
        <div className="print:hidden">
          <Eyebrow>Proof of income</Eyebrow>
          <TwoTone as="h1" className="mt-4 max-w-3xl text-[34px] sm:text-[50px]" strong="Show what you earned." muted="They check it themselves." />
        </div>
        <div className="mx-auto mt-10 max-w-4xl print:mt-0">
          <Statement />
        </div>
      </Container>
    </section>
  );
}
