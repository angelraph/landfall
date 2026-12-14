import type { Metadata } from "next";
import { Desk } from "@/components/desk";
import { Container, Eyebrow, TwoTone } from "@/components/ui";
import { NETWORKS } from "@/lib/config";

export const metadata: Metadata = {
  title: "Desk",
  description: "The Landfall Desk: live invoices, treasury and activity, read straight from the Stellar contract.",
};

export default function DeskPage() {
  const t = NETWORKS.testnet;
  return (
    <section className="bg-gradient-to-b from-mist/70 to-white">
      <Container className="pb-8 pt-12 sm:pt-16">
        <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
          <div>
            <Eyebrow>Desk · {t.label}</Eyebrow>
            <TwoTone
              as="h1"
              className="mt-4 text-[34px] sm:text-[46px]"
              strong="Receivables, live."
              muted="Straight from the contract."
            />
          </div>
          <a
            href={`${t.explorer}/contract/${t.landfall}`}
            target="_blank"
            rel="noreferrer"
            className="self-start break-all rounded-full border border-line bg-white px-4 py-2 font-mono text-[12px] text-slate hover:text-ink md:self-auto"
          >
            {t.landfall} ↗
          </a>
        </div>
        <div className="mt-10">
          <Desk />
        </div>
      </Container>
    </section>
  );
}
