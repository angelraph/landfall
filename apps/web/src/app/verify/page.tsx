import type { Metadata } from "next";
import { Container, PageHero } from "@/components/ui";
import { VerifyBoard } from "@/components/verify-board";
import { REPO_URL } from "@/lib/config";

export const metadata: Metadata = {
  title: "Verify everything",
  description: "Every Landfall claim, re-checked live from Stellar, Base and Circle in your browser: transactions, invoice states and contracts.",
};

export default function VerifyPage() {
  return (
    <>
      <PageHero
        eyebrow="For judges and the curious"
        strong="Don't trust this page. It checks itself."
        muted="Each claim below is re-read from the chain by your browser as you watch, and links to the explorer."
      />
      <Container className="mt-10 pb-24">
        <VerifyBoard />
        <p className="mt-10 max-w-2xl text-[13.5px] leading-relaxed text-slate">
          The same transactions are listed with context in{" "}
          <a href={`${REPO_URL}/blob/main/docs/EVIDENCE.md`} target="_blank" rel="noreferrer" className="text-navy-700 hover:underline">
            docs/EVIDENCE.md
          </a>
          . To reproduce them yourself, run <code className="font-mono text-[12.5px]">npm run demo</code> in{" "}
          <code className="font-mono text-[12.5px]">services/relayer</code>: it creates an invoice, pays it three ways and refunds the
          surplus to Base, printing every hash.
        </p>
      </Container>
    </>
  );
}
