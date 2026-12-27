import type { Metadata } from "next";
import { TryFlow } from "@/components/try-flow";
import { Container, Eyebrow, TwoTone } from "@/components/ui";

export const metadata: Metadata = {
  title: "Try it now",
  description: "Open a business, send an invoice and get paid from another network in about a minute. No wallet, no sign-up, free test USDC.",
};

export default function TryPage() {
  return (
    <section className="bg-gradient-to-b from-mist/70 to-white">
      <Container className="pb-8 pt-12 sm:pt-16">
        <Eyebrow>Try it now</Eyebrow>
        <TwoTone
          as="h1"
          className="mt-4 max-w-3xl text-[34px] sm:text-[46px]"
          strong="Get paid in about a minute."
          muted="No wallet, no sign-up, nothing to pay."
        />
        <p className="mt-4 max-w-2xl text-[15.5px] leading-relaxed text-slate">
          You&apos;ll be the business. A demo customer will pay you from a different network. This is test mode, so the dollars have no value, and every
          step is a real transaction you can open and check.
        </p>
        <div className="mt-10">
          <TryFlow />
        </div>
      </Container>
    </section>
  );
}
