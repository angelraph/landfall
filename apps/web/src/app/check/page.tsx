import type { Metadata } from "next";
import { CheckPayment } from "@/components/check-payment";
import { BusinessSwitch } from "@/components/network-gate";
import { Container, Eyebrow, TwoTone } from "@/components/ui";

export const metadata: Metadata = {
  title: "Check a payment",
  description: "A customer says they paid. Paste the payment code and find out if it's real, if it's fake money, and if it reached your invoice.",
};

const WHY: [string, string][] = [
  ["A screenshot can be edited", "The public record can't. We read the payment from the network itself, not from the picture."],
  ["Anyone can make a coin called USDC", "We check who made it. Only Circle's own USDC counts."],
  ["An old payment can be shown twice", "Each invoice has its own address, so a payment for something else can't pass as yours."],
];

export default function CheckPage() {
  return (
    <section className="bg-gradient-to-b from-mist/70 to-white">
      <Container className="pb-8 pt-12 sm:pt-16">
        <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
          <div>
            <Eyebrow>Check a payment</Eyebrow>
            <TwoTone as="h1" className="mt-4 max-w-3xl text-[34px] sm:text-[50px]" strong="“I've already paid.”" muted="Did they really?" />
          </div>
          <BusinessSwitch />
        </div>
        <div className="mt-10">
          <CheckPayment />
        </div>
        <div className="mx-auto mt-14 grid max-w-5xl gap-8 md:grid-cols-3">
          {WHY.map(([t, d]) => (
            <div key={t} className="border-t border-line pt-5">
              <h2 className="text-[16.5px] font-semibold text-ink">{t}</h2>
              <p className="mt-2 text-[14.5px] leading-relaxed text-slate">{d}</p>
            </div>
          ))}
        </div>
      </Container>
    </section>
  );
}
