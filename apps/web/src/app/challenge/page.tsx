import type { Metadata } from "next";
import { Challenge } from "@/components/challenge";
import { Container, PageHero } from "@/components/ui";
import { REPO_URL } from "@/lib/config";

export const metadata: Metadata = {
  title: "Try to steal it",
  description: "Seven ways to take real money out of a Landfall account. The live contract answers each one in front of you.",
};

export default function ChallengePage() {
  return (
    <>
      <PageHero
        eyebrow="Safety, tested by you"
        strong="Try to steal the money."
        muted="Play the thief, or play us with our own keys, and see what the account says."
      />
      <Container className="mt-10 pb-8">
        <Challenge />
        <div className="mt-10 grid gap-8 text-[14.5px] leading-relaxed text-slate md:grid-cols-2">
          <div>
            <h2 className="text-[17px] font-semibold text-ink">What happens when you press the button</h2>
            <p className="mt-2">
              Your browser asks a public Stellar node to run each request against the real account, exactly as it is now, and shows the answer.
              Nothing is sent to the network, so no money moves, even for the honest request at the end.
            </p>
          </div>
          <div>
            <h2 className="text-[17px] font-semibold text-ink">What it doesn&apos;t show</h2>
            <p className="mt-2">
              These are the obvious attacks, not every possible one, and they don&apos;t replace an independent security review. Our service can still
              match a payment to the wrong invoice or send extra money to the wrong place if its key is stolen.{" "}
              <a href={`${REPO_URL}/blob/main/THREAT-MODEL.md`} target="_blank" rel="noreferrer" className="text-navy-700 underline">
                Read every risk we know of
              </a>
              .
            </p>
          </div>
        </div>
      </Container>
    </>
  );
}
