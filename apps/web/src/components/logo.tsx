import { useId } from "react";

/** Landfall mark: an "L" whose foot is met by an arriving arc and a teal landing marker. */
export function LogoMark({ className = "h-8 w-8", mono = false }: { className?: string; mono?: boolean }) {
  // One id per logo: a shared one disappears everywhere when the first logo is hidden, as in print.
  const id = useId();
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true" fill="none">
      <defs>
        <linearGradient id={`${id}-navy`} x1="8" y1="6" x2="30" y2="42" gradientUnits="userSpaceOnUse">
          <stop stopColor={mono ? "currentColor" : "#0B3D91"} />
          <stop offset="1" stopColor={mono ? "currentColor" : "#0A1F44"} />
        </linearGradient>
        <linearGradient id={`${id}-teal`} x1="20" y1="8" x2="44" y2="38" gradientUnits="userSpaceOnUse">
          <stop stopColor={mono ? "currentColor" : "#22C3E6"} />
          <stop offset="1" stopColor={mono ? "currentColor" : "#12D6B0"} />
        </linearGradient>
      </defs>
      {/* The L */}
      <path d="M9 6h8v28h21v8H9V6Z" fill={`url(#${id}-navy)`} />
      {/* Arrival arc */}
      <path
        d="M21 29.5C24 17 32 9.5 43 7"
        stroke={`url(#${id}-teal)`}
        strokeWidth="3.4"
        strokeLinecap="round"
      />
      {/* Landing marker */}
      <path d="M21 25.2 26.6 31.6H15.4L21 25.2Z" fill={`url(#${id}-teal)`} />
    </svg>
  );
}

export function Logo({ className = "", dark = false }: { className?: string; dark?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <LogoMark className="h-7 w-7" />
      <span
        className={`text-[15px] font-semibold tracking-[0.22em] ${dark ? "text-white" : "text-ink"}`}
      >
        LANDFALL
      </span>
    </span>
  );
}
