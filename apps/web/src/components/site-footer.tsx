import Link from "next/link";
import { Logo } from "./logo";
import { REPO_URL } from "@/lib/config";
import { ContractLink, NetworkLabel } from "./network-gate";

const COLS = [
  {
    title: "Product",
    links: [
      { href: "/try", label: "Try it now" },
      { href: "/product", label: "What you get" },
      { href: "/how-it-works", label: "How it works" },
      { href: "/use-cases", label: "Who it's for" },
      { href: "/desk", label: "Your Desk" },
      { href: "/pay", label: "Pay an invoice" },
      { href: "/check", label: "Check a payment" },
      { href: "/statement", label: "Proof of income" },
    ],
  },
  {
    title: "Developers",
    links: [
      { href: "/developers", label: "Contract reference" },
      { href: "/integrate", label: "Add it to your app" },
      { href: "/compare", label: "Compare approaches" },
      { href: "/network", label: "Live network" },
      { href: REPO_URL, label: "Source on GitHub" },
    ],
  },
  {
    title: "Trust and help",
    links: [
      { href: "/faq", label: "Help" },
      { href: "/security", label: "Safety" },
      { href: "/verify", label: "Proof" },
      { href: "/challenge", label: "Try to steal it" },
      { href: "/receipt?id=1&net=testnet", label: "Sample receipt" },
      { href: "/judge", label: "For judges" },
      { href: "/about", label: "About" },
      { href: "/changelog", label: "Changelog" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="mt-24 print:hidden border-t border-line bg-mist/60">
      <div className="mx-auto max-w-7xl px-5 py-14 sm:px-8">
        <div className="grid gap-12 md:grid-cols-[1.4fr_repeat(3,1fr)]">
          <div>
            <Logo />
            <p className="mt-4 max-w-xs text-[14px] leading-relaxed text-slate">
              Send a link, get paid in digital dollars, and know what every payment is for.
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
            Landfall is open-source software, not a bank or money transmitter. It has not had an independent security audit yet, so please keep amounts modest. USDC is a Circle product. Landfall is independent of Circle and the Stellar Development
            Foundation.
          </p>
          <p className="shrink-0">Built for Stellar Hacks: Full Orbit · 2026</p>
        </div>
      </div>
    </footer>
  );
}
