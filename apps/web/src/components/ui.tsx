import Link from "next/link";
import type { ReactNode } from "react";

export function Container({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-7xl px-5 sm:px-8 ${className}`}>{children}</div>;
}

export function Eyebrow({ children, dark = false }: { children: ReactNode; dark?: boolean }) {
  return (
    <p
      className={`inline-flex items-center gap-2 font-mono text-[11.5px] font-medium uppercase tracking-[0.16em] ${
        dark ? "text-teal" : "text-navy-700"
      }`}
    >
      <span className={`h-px w-5 ${dark ? "bg-teal/70" : "bg-navy-700/50"}`} />
      {children}
    </p>
  );
}

/** Stripe/Linear-style two-tone heading: claim in ink, explanation muted. */
export function TwoTone({
  strong,
  muted,
  as: As = "h2",
  dark = false,
  className = "",
}: {
  strong: ReactNode;
  muted?: ReactNode;
  as?: "h1" | "h2" | "h3";
  dark?: boolean;
  className?: string;
}) {
  return (
    <As className={`headline text-balance ${className}`}>
      <span className={dark ? "text-white" : "text-ink"}>{strong}</span>
      {muted ? <span className={dark ? "text-white/50" : "text-slate-light"}> {muted}</span> : null}
    </As>
  );
}

export function PageHero({
  eyebrow,
  strong,
  muted,
  children,
}: {
  eyebrow: string;
  strong: ReactNode;
  muted?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section className="relative overflow-hidden border-b border-line">
      <div className="pointer-events-none absolute inset-0 bg-grid-light [mask-image:radial-gradient(ellipse_at_top,#000_20%,transparent_70%)]" />
      <Container className="relative pb-16 pt-14 sm:pb-20 sm:pt-20">
        <Eyebrow>{eyebrow}</Eyebrow>
        <TwoTone
          as="h1"
          strong={strong}
          muted={muted}
          className="mt-5 max-w-4xl text-[38px] sm:text-[52px] lg:text-[60px]"
        />
        {children ? <div className="mt-8">{children}</div> : null}
      </Container>
    </section>
  );
}

export function ButtonLink({
  href,
  children,
  variant = "primary",
  className = "",
}: {
  href: string;
  children: ReactNode;
  variant?: "primary" | "secondary" | "teal" | "ghost-dark";
  className?: string;
}) {
  const styles = {
    primary: "bg-ink text-white hover:bg-navy-700",
    secondary: "bg-white text-ink hairline hover:bg-mist",
    teal: "bg-teal text-navy-900 hover:bg-[#3fe3c3] glow-teal",
    "ghost-dark": "bg-white/[0.06] text-white ring-1 ring-white/15 hover:bg-white/[0.12]",
  }[variant];
  const cls = `inline-flex h-11 items-center justify-center gap-2 rounded-full px-5 text-[14.5px] font-medium transition-all hover:-translate-y-px ${styles} ${className}`;
  if (href.startsWith("http")) {
    return (
      <a href={href} target="_blank" rel="noreferrer" className={cls}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={cls}>
      {children}
    </Link>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-line bg-white ${className}`}>{children}</div>;
}

/** What each status in the contract is called on the page. */
const STATUS_WORDS: Record<string, string> = { Open: "Waiting", Partial: "Part paid", Void: "Cancelled" };
export const statusWords = (status: string) => STATUS_WORDS[status] ?? status;

export function StatusPill({ status }: { status: string }) {
  const map: Record<string, string> = {
    Paid: "bg-teal/12 text-[#078a71] ring-teal/30",
    Partial: "bg-amber/12 text-[#9a6210] ring-amber/30",
    Overpaid: "bg-cyan/12 text-[#0d7d96] ring-cyan/30",
    Open: "bg-navy-700/8 text-navy-700 ring-navy-700/20",
    Void: "bg-rose/10 text-rose ring-rose/25",
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-medium ring-1 ${
        map[status] ?? map.Open
      }`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {statusWords(status)}
    </span>
  );
}

export function ArrowRight({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={className} fill="none" aria-hidden>
      <path d="M3 8h10m0 0L9 4m4 4-4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Check({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={className} fill="none" aria-hidden>
      <path d="m3.5 8.5 3 3 6-7" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
