import Link from "next/link";
import { Logo } from "./logo";
import { REPO_URL } from "@/lib/config";
import { ContractLink, NetworkLabel } from "./network-gate";

const COLS = [
  {
    title: "Product",
    links: [
      { href: "/try", label: "Try it now" },
      { href: "/product", label: "Overview" },
      { href: "/how-it-works", label: "How it works" },
      { href: "/use-cases", label: "Use cases" },
      { href: "/compare", label: "Compare" },
      { href: "/desk", label: "Desk" },
      { href: "/pay", label: "Pay an invoice" },
    ],
  },
  {
    title: "Build",
    links: [
      { href: "/developers", label: "Developers" },
      { href: "/integrate", label: "Integrate" },
      { href: "/network", label: "Live network" },
      { href: "/judge", label: "For judges" },
      { href: "/verify", label: "Verify every claim" },
      { href: "/receipt?id=1&net=testnet", label: "Sample receipt" },
      { href: REPO_URL, label: "Source on GitHub" },
    ],
  },
  {
    title: "Trust",
    links: [
      { href: "/security", label: "Security & trust model" },
      { href: "/faq", label: "FAQ" },
      { href: "/about", label: "About" },
      { href: "/changelog", label: "Changelog" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-line bg-mist/60">
      <div className="mx-auto max-w-7xl px-5 py-14 sm:px-8">
        <div className="grid gap-12 md:grid-cols-[1.4fr_repeat(3,1fr)]">
          <div>
            <Logo />
            <p className="mt-4 max-w-xs text-[14px] leading-relaxed text-slate">
              One invoice, every chain, no memo. Settled, reconciled and refundable on Stellar.
            </p>
            <p className="mt-5 inline-flex items-center gap-2 rounded-full border border-line bg-white px-3 py-1.5 font-mono text-[12px] text-slate">
              <span className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-teal" />
              <NetworkLabel /> · <ContractLink short className="hover:text-ink" />
            </p>
          </div>
          {COLS.map((c) => (
            <div key={c.title}>
              <h3 className="text-[13px] font-medium text-ink">{c.title}</h3>
              <ul className="mt-4 space-y-2.5">
                {c.links.map((l) => (
                  <li key={l.href}>
                    {l.href.startsWith("http") ? (
                      <a href={l.href} target="_blank" rel="noreferrer" className="text-[14px] text-slate hover:text-ink">
                        {l.label} ↗
                      </a>
                    ) : (
                      <Link href={l.href} className="text-[14px] text-slate hover:text-ink">
                        {l.label}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-14 flex flex-col gap-3 border-t border-line pt-6 text-[12.5px] leading-relaxed text-slate sm:flex-row sm:items-center sm:justify-between">
          <p>
            Landfall is open-source software, not a bank or money transmitter. The contracts have not been independently audited, so we recommend modest amounts. USDC and CCTP are Circle products; Landfall is independent of Circle and the Stellar Development
            Foundation.
          </p>
          <p className="shrink-0">Built for Stellar Hacks: Full Orbit · 2026</p>
        </div>
      </div>
    </footer>
  );
}
