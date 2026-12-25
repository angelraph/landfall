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
        eyebrow="Proof"
        strong="Don't take our word for it."
        muted="Your browser checks every claim against the public record as you watch."
      />
      <Container className="mt-10 pb-24">
        <VerifyBoard />
        <p className="mt-10 max-w-2xl text-[13.5px] leading-relaxed text-slate">
          The same transactions are listed with context in{" "}
          <a href={`${REPO_URL}/blob/main/EVIDENCE.md`} target="_blank" rel="noreferrer" className="text-navy-700 hover:underline">
            EVIDENCE.md
          </a>
          . To make new ones yourself, run <code className="font-mono text-[12.5px]">npm run demo</code> in a clone of the
          repository. It needs no keys, and prints a link for every transaction.
        </p>
      </Container>
    </>
  );
}
