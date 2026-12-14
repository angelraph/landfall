"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LogoMark } from "./logo";

const W = 600;
const H = 560;
const CX = 300;
const CY = 285;

type NodeDef = { key: string; label: string; sub: string; x: number; y: number; color: string };

const NODES: NodeDef[] = [
  { key: "base", label: "Base", sub: "USDC · CCTP", x: 92, y: 110, color: "#3b82f6" },
  { key: "eth", label: "Ethereum", sub: "USDC · CCTP", x: 300, y: 40, color: "#8b9ab3" },
  { key: "arb", label: "Arbitrum", sub: "USDC · CCTP", x: 508, y: 110, color: "#28a0f0" },
  { key: "xlm", label: "Stellar wallet", sub: "W address", x: 70, y: 430, color: "#12d6b0" },
  { key: "cex", label: "Exchange", sub: "withdraw to W", x: 300, y: 525, color: "#22c3e6" },
  { key: "sol", label: "Solana", sub: "USDC · CCTP", x: 530, y: 430, color: "#9b6dff" },
];

type Packet = { from: string; start: number; end: number; reverse?: boolean };
const LOOP = 14_000;
const PACKETS: Packet[] = [
  { from: "base", start: 900, end: 2600 },
  { from: "xlm", start: 3900, end: 5400 },
  { from: "arb", start: 7000, end: 8600 },
  { from: "arb", start: 9900, end: 11600, reverse: true },
];

type Phase = {
  at: number;
  status: "Open" | "Partial" | "Paid" | "Overpaid";
  received: number;
  line: string;
};
const PHASES: Phase[] = [
  { at: 0, status: "Open", received: 0, line: "Awaiting payment on any chain" },
  { at: 2600, status: "Partial", received: 120, line: "+120.00 from Base · CCTP message settled" },
  { at: 5400, status: "Paid", received: 250, line: "+130.00 to W address · attributed" },
  { at: 8600, status: "Overpaid", received: 280, line: "+30.00 from Arbitrum · surplus held" },
  { at: 11600, status: "Paid", received: 250, line: "30.00 refunded to the payer on Arbitrum" },
];

function curve(n: NodeDef) {
  // Quadratic curve bending slightly clockwise around the centre.
  const mx = (n.x + CX) / 2;
  const my = (n.y + CY) / 2;
  const dx = CX - n.x;
  const dy = CY - n.y;
  const k = 0.18;
  return `M ${n.x} ${n.y} Q ${mx - dy * k} ${my + dx * k} ${CX} ${CY}`;
}

const STATUS_STYLE: Record<Phase["status"], string> = {
  Open: "bg-white/10 text-white/80 ring-white/20",
  Partial: "bg-amber/15 text-amber ring-amber/40",
  Paid: "bg-teal/15 text-teal ring-teal/40",
  Overpaid: "bg-cyan/15 text-cyan ring-cyan/40",
};

export function HeroOrbit() {
  const pathRefs = useRef<Record<string, SVGPathElement | null>>({});
  const dotRefs = useRef<(SVGGElement | null)[]>([]);
  const ringRef = useRef<SVGCircleElement>(null);
  const [phase, setPhase] = useState(0);
  const [activeFrom, setActiveFrom] = useState<string | null>(null);
  const paths = useMemo(() => Object.fromEntries(NODES.map((n) => [n.key, curve(n)])), []);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      setPhase(2);
      return;
    }
    let raf = 0;
    let last = -1;
    let lastActive: string | null = null;
    const t0 = performance.now();
    const frame = (now: number) => {
      const t = (now - t0) % LOOP;
      // phase
      let p = 0;
      for (let i = 0; i < PHASES.length; i++) if (t >= PHASES[i].at) p = i;
      if (p !== last) {
        last = p;
        setPhase(p);
        if (ringRef.current && p > 0) {
          ringRef.current.classList.remove("lf-ring");
          void ringRef.current.getBoundingClientRect();
          ringRef.current.classList.add("lf-ring");
        }
      }
      // packets
      let active: string | null = null;
      PACKETS.forEach((pk, i) => {
        const g = dotRefs.current[i];
        const path = pathRefs.current[pk.from];
        if (!g || !path) return;
        if (t < pk.start || t > pk.end) {
          g.style.opacity = "0";
          return;
        }
        active = pk.from;
        let u = (t - pk.start) / (pk.end - pk.start);
        u = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2; // ease in-out
        if (pk.reverse) u = 1 - u;
        const len = path.getTotalLength();
        const pt = path.getPointAtLength(u * len);
        g.setAttribute("transform", `translate(${pt.x} ${pt.y})`);
        g.style.opacity = "1";
      });
      if (active !== lastActive) {
        lastActive = active;
        setActiveFrom(active);
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  const ph = PHASES[phase];
  const pct = Math.min(100, (ph.received / 250) * 100);

  return (
    <div className="relative mx-auto aspect-[600/560] w-full max-w-[600px] select-none">
      <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 h-full w-full" aria-hidden>
        <defs>
          <radialGradient id="orbit-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0" stopColor="#12D6B0" stopOpacity="0.28" />
            <stop offset="1" stopColor="#12D6B0" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="trail" x1="0" x2="1">
            <stop offset="0" stopColor="#22C3E6" stopOpacity="0.05" />
            <stop offset="1" stopColor="#12D6B0" stopOpacity="0.55" />
          </linearGradient>
        </defs>

        <ellipse cx={CX} cy={CY} rx="232" ry="222" fill="none" stroke="rgba(255,255,255,0.06)" />
        <ellipse cx={CX} cy={CY} rx="150" ry="140" fill="none" stroke="rgba(255,255,255,0.05)" strokeDasharray="2 6" />
        <circle cx={CX} cy={CY} r="190" fill="url(#orbit-glow)" />

        {NODES.map((n) => (
          <path
            key={n.key}
            ref={(el) => {
              pathRefs.current[n.key] = el;
            }}
            d={paths[n.key]}
            fill="none"
            stroke={activeFrom === n.key ? "url(#trail)" : "rgba(255,255,255,0.09)"}
            strokeWidth={activeFrom === n.key ? 1.6 : 1}
            strokeDasharray={activeFrom === n.key ? "0" : "3 5"}
            style={{ transition: "stroke 400ms" }}
          />
        ))}

        <circle ref={ringRef} cx={CX} cy={CY} r="80" fill="none" stroke="#12D6B0" strokeWidth="1.5" opacity="0" />

        {PACKETS.map((pk, i) => (
          <g
            key={i}
            ref={(el) => {
              dotRefs.current[i] = el;
            }}
            style={{ opacity: 0 }}
          >
            <circle r="11" fill={pk.reverse ? "#22C3E6" : "#12D6B0"} opacity="0.18" />
            <circle r="4.5" fill={pk.reverse ? "#22C3E6" : "#12D6B0"} />
          </g>
        ))}
      </svg>

      {/* Chain nodes */}
      {NODES.map((n) => (
        <div
          key={n.key}
          className="absolute -translate-x-1/2 -translate-y-1/2"
          style={{ left: `${(n.x / W) * 100}%`, top: `${(n.y / H) * 100}%` }}
        >
          <div
            className={`flex items-center gap-2 rounded-full border px-2.5 py-1.5 backdrop-blur transition-all duration-300 sm:px-3 ${
              activeFrom === n.key
                ? "border-teal/50 bg-navy-800/90 shadow-[0_0_24px_-4px_rgba(18,214,176,0.6)]"
                : "border-white/10 bg-navy-900/70"
            }`}
          >
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: n.color }} />
            <span className="whitespace-nowrap text-[10.5px] font-medium text-white sm:text-[12px]">{n.label}</span>
            <span className="hidden whitespace-nowrap font-mono text-[10px] text-white/45 md:inline">{n.sub}</span>
          </div>
        </div>
      ))}

      {/* Invoice card */}
      <div className="absolute left-1/2 top-[50.9%] w-[58%] max-w-[290px] -translate-x-1/2 -translate-y-1/2">
        <div className="rounded-2xl border border-white/12 bg-navy-900/90 p-3.5 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.7)] backdrop-blur-xl sm:p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <LogoMark className="h-5 w-5" />
              <span className="font-mono text-[10.5px] text-white/55 sm:text-[11px]">INV-1042</span>
            </div>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-medium ring-1 transition-colors duration-500 sm:text-[11px] ${STATUS_STYLE[ph.status]}`}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-current" />
              {ph.status}
            </span>
          </div>
          <div className="mt-2.5 flex items-baseline justify-between gap-2">
            <span className="text-[19px] font-semibold tracking-tight text-white tabular-nums sm:text-[24px]">
              {ph.received.toFixed(2)}
            </span>
            <span className="text-[11px] text-white/45 sm:text-[12px]">of 250.00 USDC</span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-cyan to-teal transition-[width] duration-700 ease-out"
              style={{ width: `${pct}%` }}
            />
          </div>
          <p key={phase} className="lf-line mt-2.5 truncate font-mono text-[10px] text-white/60 sm:text-[11px]">
            {ph.line}
          </p>
        </div>
      </div>

      <style>{`
        .lf-ring { animation: lf-ring 1.1s cubic-bezier(.2,.7,.2,1); }
        @keyframes lf-ring { 0% { opacity: .9; r: 70; } 100% { opacity: 0; r: 150; } }
        .lf-line { animation: lf-line .5s ease-out; }
        @keyframes lf-line { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }
      `}</style>
    </div>
  );
}
