"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Logo } from "./logo";
import { NetworkSwitch } from "./network-gate";

export const NAV = [
  { href: "/try", label: "Try it" },
  { href: "/product", label: "Product" },
  { href: "/how-it-works", label: "How it works" },
  { href: "/use-cases", label: "Use cases" },
  { href: "/developers", label: "Developers" },
  { href: "/security", label: "Security" },
  { href: "/network", label: "Live network" },
  { href: "/verify", label: "Verify" },
  { href: "/faq", label: "FAQ" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
  }, [open]);

  return (
    <header
      className={`sticky top-0 z-50 transition-[background,box-shadow] duration-300 ${
        scrolled || open
          ? "bg-white/85 shadow-[0_1px_0_0_var(--color-line)] backdrop-blur-xl"
          : "bg-white/0"
      }`}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5 sm:px-8">
        <Link href="/" aria-label="Landfall home" onClick={() => setOpen(false)}>
          <Logo />
        </Link>

        <nav className="hidden items-center gap-0.5 xl:flex" aria-label="Main">
          {NAV.filter((n) => n.href !== "/try").map((n) => {
            const active = pathname === n.href;
            return (
              <Link
                key={n.href}
                href={n.href}
                className={`whitespace-nowrap rounded-full px-2.5 py-1.5 text-[14px] transition-colors ${
                  active ? "bg-mist text-ink" : "text-slate hover:text-ink"
                }`}
              >
                {n.label === "Live network" ? (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-teal" />
                    {n.label}
                  </span>
                ) : (
                  n.label
                )}
              </Link>
            );
          })}
        </nav>

        <div className="hidden items-center gap-2 xl:flex">
          <NetworkSwitch />
          <Link
            href="/desk"
            className="whitespace-nowrap rounded-full px-3 py-2 text-[14px] font-medium text-ink transition-colors hover:bg-mist"
          >
            Desk
          </Link>
          <Link
            href="/try"
            className="whitespace-nowrap rounded-full bg-ink px-4 py-2 text-[14px] font-medium text-white transition-transform hover:-translate-y-px hover:bg-navy-700"
          >
            Try it now
          </Link>
        </div>

        <NetworkSwitch className="ml-auto mr-3 xl:hidden" />
        <button
          type="button"
          className="relative -mr-2 grid h-10 w-10 place-items-center rounded-full xl:hidden"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          <span
            className={`absolute h-[1.5px] w-5 bg-ink transition-transform duration-300 ${
              open ? "rotate-45" : "-translate-y-[4px]"
            }`}
          />
          <span
            className={`absolute h-[1.5px] w-5 bg-ink transition-transform duration-300 ${
              open ? "-rotate-45" : "translate-y-[4px]"
            }`}
          />
        </button>
      </div>

      {/* Mobile sheet */}
      <div
        className={`fixed inset-x-0 top-16 h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain bg-white px-5 pb-10 transition-[opacity,transform] duration-300 xl:hidden ${
          open ? "pointer-events-auto translate-y-0 opacity-100" : "pointer-events-none -translate-y-2 opacity-0"
        }`}
      >
        <nav className="flex flex-col divide-y divide-line border-y border-line" aria-label="Mobile">
          {[...NAV, { href: "/compare", label: "Compare" }, { href: "/integrate", label: "Integrate" }, { href: "/desk", label: "Desk" }, { href: "/pay", label: "Pay an invoice" }, { href: "/judge", label: "For judges" }, { href: "/changelog", label: "Changelog" }, { href: "/about", label: "About" }].map((n) => (
            <Link
              key={n.href}
              href={n.href}
              onClick={() => setOpen(false)}
              className={`flex items-center justify-between py-3 text-[16px] ${
                pathname === n.href ? "text-ink font-medium" : "text-slate"
              }`}
            >
              {n.label}
              <span aria-hidden className="text-slate-light">→</span>
            </Link>
          ))}
        </nav>
        <Link
          href="/try"
          onClick={() => setOpen(false)}
          className="mt-6 flex h-12 items-center justify-center rounded-full bg-ink text-[15px] font-medium text-white"
        >
          Try it now
        </Link>
      </div>
    </header>
  );
}
