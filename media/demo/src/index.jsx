import { loadFont } from "@remotion/fonts";
import React from "react";
import { AbsoluteFill, Audio, Composition, Easing, OffthreadVideo, Sequence, interpolate, registerRoot, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { FPS, SCENES, SECONDS } from "./captions.js";
import customer from "./clips/customer.json";
import desk from "./clips/desk.json";
import developers from "./clips/developers.json";
import home from "./clips/home.json";
import journey from "./clips/journey.json";
import passkey from "./clips/passkey.json";
import receipt from "./clips/receipt.json";
import verify from "./clips/verify.json";

loadFont({ family: "Inter", url: staticFile("fonts/inter.woff2"), weight: "100 900" });
loadFont({ family: "JetBrains Mono", url: staticFile("fonts/jetbrains.woff2"), weight: "100 800" });

const CLIPS = { customer, desk, developers, home, journey, passkey, receipt, verify };
const C = { ink: "#0a1f44", deep: "#061430", navy: "#0b3d91", teal: "#12d6b0", cyan: "#22c3e6", slate: "#5b6b86", light: "#8b9ab3", mist: "#f5f7fb", line: "#e4e9f2", amber: "#f2a93b", rose: "#e5566d" };
const mono = { fontFamily: "JetBrains Mono" };
const f = (s) => Math.round(s * FPS);
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" };
const ease = Easing.bezier(0.22, 1, 0.36, 1);
const scene = Object.fromEntries(SCENES.map((s) => [s.id, s]));

/** Rises into place at `at` seconds. */
function Rise({ at = 0, y = 26, style, children }) {
  const t = useCurrentFrame() / FPS;
  const p = interpolate(t, [at, at + 0.7], [0, 1], { ...clamp, easing: ease });
  return <div style={{ opacity: p, transform: `translateY(${(1 - p) * y}px)`, ...style }}>{children}</div>;
}

const Dark = ({ children }) => (
  <AbsoluteFill style={{ background: `radial-gradient(1200px 760px at 72% 18%, #10306b 0%, ${C.deep} 62%, #030a1c 100%)`, color: "white", fontFamily: "Inter" }}>{children}</AbsoluteFill>
);
const Light = ({ children }) => (
  <AbsoluteFill style={{ background: `radial-gradient(1300px 800px at 80% 0%, #dff7f3 0%, ${C.mist} 55%, #eaf0fa 100%)`, color: C.ink, fontFamily: "Inter" }}>{children}</AbsoluteFill>
);

/** The Landfall mark, drawn as it arrives. */
function Mark({ size, at = 0, dark = true }) {
  const frame = useCurrentFrame();
  const t = frame / FPS - at;
  const p = (a, b) => interpolate(t, [a, b], [0, 1], { ...clamp, easing: ease });
  const land = spring({ frame: frame - f(at + 0.75), fps: FPS, config: { damping: 11 } });
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} fill="none">
      <defs><linearGradient id="arc" x1="20" y1="8" x2="44" y2="38" gradientUnits="userSpaceOnUse"><stop stopColor={C.cyan} /><stop offset="1" stopColor={C.teal} /></linearGradient></defs>
      <path d="M9 6h8v28h21v8H9V6Z" fill={dark ? "white" : C.ink} opacity={p(0, 0.5)} />
      <path d="M43 7C32 9.5 24 17 21 29.5" stroke="url(#arc)" strokeWidth="3.4" strokeLinecap="round" strokeDasharray="34" strokeDashoffset={34 * (1 - p(0.25, 0.95))} opacity={t > 0.25 ? 1 : 0} />
      <path d="M21 25.2 26.6 31.6H15.4L21 25.2Z" fill="url(#arc)" opacity={Math.min(1, land)} transform={`translate(21 29) scale(${land}) translate(-21 -29)`} />
    </svg>
  );
}

function Intro() {
  const t = useCurrentFrame() / FPS;
  const s = scene.intro;
  return (
    <Dark>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", transform: `scale(${1 + t * 0.006})` }}>
        <Mark size={210} at={0.1} />
        <Rise at={0.7} style={{ marginTop: 34, fontSize: 88, fontWeight: 600, letterSpacing: "0.22em", paddingLeft: "0.22em" }}>LANDFALL</Rise>
        <Rise at={s.says("Get paid")} style={{ marginTop: 30, fontSize: 42, color: "#c6d3ea" }}>One invoice, every chain, <span style={{ color: C.teal }}>no memo.</span></Rise>
      </AbsoluteFill>
    </Dark>
  );
}

function Problem() {
  const s = scene.problem;
  const rows = [["+ $50.00", "from 0x83…a1f0", "Base", s.says("different apps")], ["+ $50.00", "from GCK4…9QXM, memo empty", "Stellar", s.says("different networks")], ["+ $120.00", "from 0x1c…77de", "Arbitrum", s.says("The money arrives")]];
  return (
    <Light>
      <div style={{ position: "absolute", left: 130, top: 190, width: 700 }}>
        <Rise at={0.2} style={{ fontSize: 28, fontWeight: 600, color: C.navy }}>Ada Design Studio</Rise>
        <Rise at={0.5} style={{ fontSize: 76, fontWeight: 600, letterSpacing: "-0.03em", lineHeight: 1.08, marginTop: 18 }}>You got paid.<br /><span style={{ color: C.light }}>By whom?</span></Rise>
        <Rise at={s.says("One forgotten")} style={{ marginTop: 44, fontSize: 31, color: C.slate, lineHeight: 1.45 }}>No name. No invoice number.<br />A memo the client had to remember.</Rise>
        <Rise at={s.says("if a client")} style={{ marginTop: 24, fontSize: 31, color: C.rose, fontWeight: 500 }}>And $20 too much, to send back somehow.</Rise>
      </div>
      <div style={{ position: "absolute", right: 130, top: 170, width: 820, display: "grid", gap: 26 }}>
        {rows.map(([amount, from, chain, at], i) => (
          <Rise key={i} at={at} y={60} style={{ background: "white", border: `1px solid ${C.line}`, borderRadius: 30, padding: "34px 40px", boxShadow: "0 40px 90px -60px rgba(10,31,68,.5)", display: "flex", alignItems: "center", gap: 30 }}>
            <div style={{ width: 76, height: 76, borderRadius: 38, background: "#fdf1dd", color: "#a86a08", display: "grid", placeItems: "center", fontSize: 40, fontWeight: 600 }}>?</div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 40, fontWeight: 600 }}>{amount}</div>
              <div style={{ ...mono, fontSize: 23, color: C.slate, marginTop: 6 }}>{from}</div>
            </div>
            <div style={{ fontSize: 23, color: C.slate, background: C.mist, borderRadius: 20, padding: "9px 20px" }}>{chain}</div>
          </Rise>
        ))}
        <Rise at={0} style={{ textAlign: "right", fontSize: 20, color: C.light }}>Illustration</Rise>
      </div>
    </Light>
  );
}

function Idea() {
  const s = scene.idea;
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const paid = s.says("the invoice marks");
  const go = interpolate(t, [s.says("when money"), paid], [0, 1], { ...clamp, easing: Easing.inOut(Easing.cubic) });
  const pop = spring({ frame: frame - f(paid), fps: FPS, config: { damping: 12 } });
  const lanes = [["Base", "0x7a41…c09e", 250], ["Arbitrum (test network)", "0x7a41…c09e", 450], ["Stellar", "WCUW74…AAQ2", 650]];
  return (
    <Dark>
      <Rise at={0.1} style={{ position: "absolute", top: 90, width: "100%", textAlign: "center", fontSize: 58, fontWeight: 600, letterSpacing: "-0.02em" }}>The address <span style={{ color: C.teal }}>is</span> the invoice.</Rise>
      <svg width="1920" height="1080" style={{ position: "absolute" }}>
        {lanes.map(([n, , y], i) => {
          const d = `M 830 ${y + 65} C 1010 ${y + 65}, 1010 515, 1180 515`;
          return (
            <g key={n}>
              <path d={d} fill="none" stroke="#28477f" strokeWidth="3" strokeDasharray="700" strokeDashoffset={interpolate(t, [0.9 + i * 0.25, 1.8 + i * 0.25], [700, 0], clamp)} />
              {i === 0 && go > 0 && go < 1 ? <circle r="13" fill={C.teal} style={{ offsetPath: `path("${d}")`, offsetDistance: `${go * 100}%` }} /> : null}
            </g>
          );
        })}
      </svg>
      {lanes.map(([n, a, y], i) => (
        <Rise key={n} at={0.5 + i * 0.25} style={{ position: "absolute", left: 300, top: y, width: 530, height: 130, borderRadius: 28, background: "rgba(255,255,255,.07)", border: "1px solid rgba(255,255,255,.14)", padding: "24px 34px", boxSizing: "border-box" }}>
          <div style={{ fontSize: 24, color: "#a9bbdb" }}>Address on {n}</div>
          <div style={{ ...mono, fontSize: 31, marginTop: 8 }}>{a}</div>
        </Rise>
      ))}
      <Rise at={0.3} style={{ position: "absolute", left: 1180, top: 365, width: 440, height: 300, borderRadius: 34, background: "white", color: C.ink, padding: 40, boxSizing: "border-box" }}>
        <div style={{ fontSize: 25, color: C.slate }}>Invoice 12</div>
        <div style={{ fontSize: 70, fontWeight: 600, marginTop: 8, letterSpacing: "-0.03em" }}>$50.00</div>
        <div style={{ position: "relative", height: 60, marginTop: 24 }}>
          <span style={{ position: "absolute", background: "#e6edfa", color: C.navy, borderRadius: 30, padding: "11px 26px", fontSize: 27, fontWeight: 500, opacity: 1 - Math.min(1, pop) }}>Open</span>
          <span style={{ position: "absolute", background: "#dcf9f2", color: "#077a63", borderRadius: 30, padding: "11px 26px", fontSize: 27, fontWeight: 600, opacity: Math.min(1, pop), transform: `scale(${0.7 + 0.3 * pop})`, transformOrigin: "left" }}>✓ Paid</span>
        </div>
      </Rise>
      <Rise at={0.3} style={{ position: "absolute", bottom: 175, width: "100%", textAlign: "center", fontSize: 20, color: "#7f94ba" }}>Illustration</Rise>
    </Dark>
  );
}

const VW = 1560, VH = 877.5; // the recorded page on screen
/** Where the recorded mouse is at clip time `t`, in page pixels. */
function mouse(points, t) {
  const k = Math.max(0, points.findLastIndex((p) => p.t <= t));
  const a = points[k], b = points[k + 1];
  if (!b || (a.x === b.x && a.y === b.y)) return a;
  const p = Easing.inOut(Easing.cubic)(Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))));
  return { x: a.x + (b.x - a.x) * p, y: a.y + (b.y - a.y) * p };
}

/** One stretch of a recording. `from`/`to` are clip seconds, `at`/`end` scene seconds. A wait that is sped up says so. */
function Shot({ clip, from, to, at, end, zoom, label, url }) {
  const frame = useCurrentFrame();
  const { cursor, seconds } = CLIPS[clip];
  const last = Math.min(to, seconds - 0.1);
  const rate = Math.max(0.35, (last - from) / (end - at));
  const now = from + (frame / FPS) * rate;
  const m = mouse(cursor, now);
  const click = cursor.findLast((c) => c.click && c.t <= now && now - c.t < 0.5 * Math.max(1, rate));
  const wave = click ? (now - click.t) / (0.5 * Math.max(1, rate)) : 1;
  const z = zoom ? interpolate(frame / FPS, [zoom.after ?? 0.2, (zoom.after ?? 0.2) + 1.2], [zoom.start ?? 1, zoom.scale], { ...clamp, easing: Easing.inOut(Easing.cubic) }) : 1;
  const k = VW / 1280;
  const real = clip === "receipt" || clip === "desk";
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", left: (1920 - VW) / 2, top: 34, width: VW, borderRadius: 22, overflow: "hidden", background: "white", boxShadow: "0 60px 140px -60px rgba(10,31,68,.55), 0 0 0 1px rgba(10,31,68,.08)" }}>
        <div style={{ height: 48, background: "#eef2f9", display: "flex", alignItems: "center", padding: "0 22px", gap: 9 }}>
          {["#f0b7bf", "#f6d9a6", "#a9e6d8"].map((c) => <span key={c} style={{ width: 13, height: 13, borderRadius: 7, background: c }} />)}
          <span style={{ margin: "0 auto", background: "white", borderRadius: 14, padding: "4px 30px", fontSize: 18, color: C.slate }}>landfall-tau.vercel.app{url}</span>
          <span style={{ fontSize: 17, fontWeight: 600, color: real ? "#077a63" : C.navy }}>{real ? "Main network" : clip === "verify" || clip === "developers" ? "" : "Test network"}</span>
        </div>
        <div style={{ position: "relative", height: VH, overflow: "hidden" }}>
          <div style={{ position: "absolute", inset: 0, transform: `scale(${z})`, transformOrigin: zoom ? `${zoom.x * 100}% ${zoom.y * 100}%` : "50% 50%" }}>
            <OffthreadVideo muted src={staticFile(`clips/${clip}.mp4`)} trimBefore={f(from)} playbackRate={rate} style={{ width: VW, display: "block" }} />
            {clip === "verify" || clip === "receipt" || clip === "desk" || clip === "developers" ? null : (
              <>
                {wave < 1 ? <span style={{ position: "absolute", left: m.x * k - 45, top: m.y * k - 45, width: 90, height: 90, borderRadius: 45, border: `4px solid ${C.teal}`, opacity: 1 - wave, transform: `scale(${0.25 + wave})` }} /> : null}
                <svg width="34" height="42" viewBox="0 0 17 21" style={{ position: "absolute", left: m.x * k - 2, top: m.y * k - 2, filter: "drop-shadow(0 3px 5px rgba(10,31,68,.35))" }}><path d="M1 1v15.2l3.9-3.6 2.6 6.2 2.7-1.1-2.6-6.1h5.3L1 1Z" fill={C.ink} stroke="white" strokeWidth="1.2" /></svg>
              </>
            )}
          </div>
        </div>
      </div>
      {rate > 1.35 && !label?.skip ? <Badge>{`Sped up ${rate.toFixed(rate < 3 ? 1 : 0)}×`}{label ? ` · ${label}` : ""}</Badge> : null}
    </AbsoluteFill>
  );
}
const Badge = ({ children }) => (
  <div style={{ position: "absolute", right: 206, top: 876, background: C.ink, color: "white", borderRadius: 26, padding: "11px 24px", fontSize: 23, fontWeight: 500, display: "flex", gap: 10, boxShadow: "0 16px 40px -14px rgba(10,31,68,.7)" }}><span style={{ color: C.teal }}>▶▶</span>{children}</div>
);

/** Shots after one another. Each starts at `at` (scene seconds) and runs until the next one. */
function Shots({ id, list }) {
  const { length } = scene[id];
  return (
    <Light>
      {list.map((s, i) => {
        const at = s.at ?? 0, end = list[i + 1]?.at ?? length + 0.4;
        return <Sequence key={i} from={f(at)} durationInFrames={f(end) - f(at)}><Shot {...s} at={at} end={end} /></Sequence>;
      })}
    </Light>
  );
}

const J = journey.marks, clicked = home.cursor.find((c) => c.click).t;
function Create() {
  const s = scene.create, made = s.says("Behind that button");
  return <Shots id="create" list={[
    { clip: "home", url: "", from: clicked - 6.4, to: clicked + 0.5, at: 0 },
    { clip: "journey", url: "/try", from: J.form - 1.9, to: J.creating + 0.3, at: s.says("Type the business"), label: "typing" },
    { clip: "journey", url: "/try", from: J.creating + 0.3, to: J.ready + 1.6, at: made, label: "opening the contract" },
  ]} />;
}
const Customer = () => <Shots id="customer" list={[
  { clip: "customer", url: "/pay", from: Math.max(0.1, customer.marks.question - 0.9), to: customer.marks.question + 5.2, at: 0 },
  { clip: "customer", url: "/pay", from: customer.marks.address - 1.3, to: customer.seconds - 0.4, at: scene.customer.says("They get") },
]} />;
function Pay() {
  const s = scene.pay;
  return <Shots id="pay" list={[
    { clip: "journey", url: "/try", from: J.resume, to: J.paying + 0.8, at: 0 },
    { clip: "journey", url: "/try", from: J.paying + 0.8, to: J.paid - 0.2, at: s.says("leave Base"), label: `really ${Math.round(J.paid - J.paying)} seconds` },
    { clip: "journey", url: "/try", from: J.paid - 0.2, to: J.paid + 3.4, at: s.says("the invoice is paid") },
  ]} />;
}
function Refund() {
  const s = scene.refund, press = s.says("She presses");
  return <Shots id="refund" list={[
    { clip: "journey", url: "/try", from: J.paid + 1.5, to: J.refundStart, at: 0 },
    { clip: "journey", url: "/try", from: J.refundStart, to: J.refunding + 0.6, at: press },
    { clip: "journey", url: "/try", from: J.refunding + 0.6, to: J.returned + 0.2, at: s.says("goes back"), label: `really ${Math.round(J.returned - J.refunding)} seconds` },
    { clip: "journey", url: "/try", from: J.returned + 0.2, to: J.returned + 3, at: s.length - 1.7 },
  ]} />;
}

/** Times and hashes: docs/EVIDENCE.md, "Mainnet, settled by the hosted service". */
function Mainnet() {
  const s = scene.mainnet, show = s.says("Our own computer");
  const rows = [
    ["16:42:57", "1.005072 USDC leaves the payer's wallet", "Base", "0xc094333a…", s.says("about one dollar")],
    ["16:43:13", "Invoice 3 is paid", "Stellar", "4a594e43…", s.says("Sixteen"), "16 seconds"],
    ["16:43:58", "The owner sends back the extra 0.104942", "Stellar", "f9e2f243…", s.says("The owner sent")],
    ["16:44:09", "It reaches the payer's wallet", "Base", "0xa55cb33d…", s.says("eleven"), "11 seconds"],
  ];
  return (
    <>
      <Dark>
        <Rise at={s.says("This is real")} style={{ position: "absolute", left: 170, top: 90, fontSize: 68, fontWeight: 600, letterSpacing: "-0.02em" }}>Real money, <span style={{ color: C.teal }}>on the main network.</span></Rise>
        <Rise at={s.says("On the")} style={{ position: "absolute", left: 172, top: 186, fontSize: 27, color: "#a9bbdb" }}>24 December 2026, times in UTC</Rise>
        <div style={{ position: "absolute", left: 170, top: 265, width: 1580, display: "grid", gap: 22 }}>
          {rows.map(([time, what, chain, hash, at, took]) => (
            <Rise key={hash} at={at} y={40} style={{ display: "flex", alignItems: "center", gap: 34, background: "rgba(255,255,255,.07)", border: "1px solid rgba(255,255,255,.13)", borderRadius: 28, padding: "30px 38px" }}>
              <span style={{ ...mono, fontSize: 30, color: "#a9bbdb" }}>{time}</span>
              <span style={{ fontSize: 35, fontWeight: 500, flex: 1 }}>{what}{took ? <span style={{ marginLeft: 24, background: C.teal, color: C.deep, borderRadius: 24, padding: "7px 20px", fontSize: 26, fontWeight: 600 }}>{took}</span> : null}</span>
              <span style={{ fontSize: 25, color: "#c6d3ea" }}>{chain}</span>
              <span style={{ ...mono, fontSize: 24, color: C.cyan, width: 190, textAlign: "right" }}>{hash}</span>
            </Rise>
          ))}
        </div>
      </Dark>
      <Sequence from={f(show)}>
        <FadeIn><Light><Shot clip="receipt" url="/receipt?id=3" from={receipt.marks.top - 0.5} to={receipt.marks.history - 1.9} at={0} end={s.length - show + 0.4} label={{ skip: true }} /></Light></FadeIn>
      </Sequence>
    </>
  );
}
function FadeIn({ children }) {
  return <AbsoluteFill style={{ opacity: interpolate(useCurrentFrame(), [0, 10], [0, 1], clamp) }}>{children}</AbsoluteFill>;
}
const Desk = () => <Shots id="desk" list={[
  { clip: "desk", url: "/desk", from: desk.marks.top - 0.4, to: desk.marks.top + 2.3, at: 0 },
  { clip: "desk", url: "/desk", from: desk.marks.top + 2.3, to: desk.seconds - 0.3, at: scene.desk.says("and every change"), label: { skip: true }, zoom: { x: 1, y: 0.25, scale: 1.55, after: 0.5 } },
]} />;
const More = () => <Shots id="more" list={[
  { clip: "passkey", url: "/try", from: passkey.marks.start - 0.8, to: passkey.seconds - 0.4, at: 0 },
  { clip: "developers", url: "/integrate", from: developers.marks.kit - 0.4, to: developers.marks.kit + 2.8, at: scene.more.says("Developers"), label: { skip: true } },
  { clip: "developers", url: "/integrate", from: developers.marks.kit + 2.8, to: developers.seconds - 0.3, at: scene.more.says("And A.I.") - 0.5, label: { skip: true } },
]} />;
function Verify() {
  const v = verify.marks, s = scene.verify, done = s.says("in your own");
  return <Shots id="verify" list={[
    { clip: "verify", url: "/verify", from: v.start, to: v.done, at: 0, label: `really ${Math.round(v.done - v.start)} seconds` },
    { clip: "verify", url: "/verify", from: v.done, to: v.done + 2.3, at: done },
  ]} />;
}

function Honest() {
  const s = scene.honest;
  const rows = [["Not yet", "Independent security audit", s.says("no independent"), C.amber], ["Not yet", "Open to every business with real money. Today it's only our own contract", s.says("Landfall serves"), C.amber], ["Next", "An audit first, then we open it to every business", s.says("Opening it"), C.teal]];
  return (
    <Light>
      <Rise at={0.1} style={{ position: "absolute", left: 200, top: 170, fontSize: 80, fontWeight: 600, letterSpacing: "-0.03em" }}>What isn't done</Rise>
      <div style={{ position: "absolute", left: 200, top: 330, width: 1520, display: "grid", gap: 28 }}>
        {rows.map(([tag, what, at, color]) => (
          <Rise key={what} at={at} y={40} style={{ display: "flex", alignItems: "center", gap: 34, background: "white", border: `1px solid ${C.line}`, borderRadius: 30, padding: "38px 44px", boxShadow: "0 40px 90px -70px rgba(10,31,68,.5)" }}>
            <span style={{ width: 130, textAlign: "center", background: `${color}33`, color: C.ink, borderRadius: 26, padding: "10px 0", fontSize: 25, fontWeight: 600 }}>{tag}</span>
            <span style={{ fontSize: 38, fontWeight: 500 }}>{what}</span>
          </Rise>
        ))}
      </div>
    </Light>
  );
}

function Outro() {
  const s = scene.outro;
  return (
    <Dark>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingBottom: 90, boxSizing: "border-box" }}>
        <Mark size={150} at={0.05} />
        <div style={{ marginTop: 36, fontSize: 84, fontWeight: 600, letterSpacing: "-0.03em", display: "flex", gap: 24 }}>
          <Rise at={s.says("One invoice")}>One invoice,</Rise><Rise at={s.says("every chain")}>every chain,</Rise><Rise at={s.says("no memo")} style={{ color: C.teal }}>no memo.</Rise>
        </div>
        <Rise at={s.says("Try it")} style={{ marginTop: 56, background: C.teal, color: C.deep, borderRadius: 50, padding: "24px 54px", fontSize: 42, fontWeight: 600 }}>landfall-tau.vercel.app/try</Rise>
        <Rise at={s.says("with no wallet")} style={{ marginTop: 34, fontSize: 28, color: "#a9bbdb" }}>For judges: /judge &nbsp;·&nbsp; Code: github.com/angelraph/landfall</Rise>
      </AbsoluteFill>
    </Dark>
  );
}

const VIEWS = { intro: Intro, problem: Problem, idea: Idea, create: Create, customer: Customer, pay: Pay, refund: Refund, mainnet: Mainnet, desk: Desk, more: More, verify: Verify, honest: Honest, outro: Outro };
const FADE = 0.4;

function Scene({ id, first, last }) {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const View = VIEWS[id];
  const inn = interpolate(frame, [0, f(first ? 0.6 : FADE)], [0, 1], clamp);
  const out = last ? interpolate(frame, [durationInFrames - f(1.1), durationInFrames - 2], [1, 0], clamp) : 1;
  return <AbsoluteFill style={{ opacity: inn * out }}><View /></AbsoluteFill>;
}

function Captions({ id }) {
  const t = useCurrentFrame() / FPS;
  const line = scene[id].captions.find((c) => t >= c.at - 0.05 && t < c.until - 0.05);
  if (!line || id === "outro") return null;
  return (
    <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: 26, fontFamily: "Inter" }}>
      <div style={{ background: "rgba(6,20,48,.92)", color: "white", fontSize: 37, fontWeight: 500, borderRadius: 18, padding: "13px 32px", boxShadow: "0 0 0 1px rgba(255,255,255,.08)" }}>{line.text}</div>
    </AbsoluteFill>
  );
}

function Demo() {
  const { durationInFrames } = useVideoConfig();
  return (
    <AbsoluteFill style={{ background: "#030a1c" }}>
      {SCENES.map((s, i) => (
        <Sequence key={s.id} from={f(s.start)} durationInFrames={f(s.length + (i < SCENES.length - 1 ? FADE : 0))} name={s.id}><Scene id={s.id} first={i === 0} last={i === SCENES.length - 1} /></Sequence>
      ))}
      {SCENES.map((s) => (
        <Sequence key={s.id} from={f(s.start)} durationInFrames={f(s.length)} name={`${s.id} voice`}>
          <Captions id={s.id} />
          <Sequence from={f(s.voiceAt)}><Audio src={staticFile(`voice/${s.id}.mp3`)} /></Sequence>
        </Sequence>
      ))}
      <Audio src={staticFile("music.wav")} volume={(n) => interpolate(n, [0, 45, durationInFrames - 75, durationInFrames - 2], [0, 0.16, 0.16, 0], clamp)} />
    </AbsoluteFill>
  );
}

registerRoot(() => <Composition id="Demo" component={Demo} width={1920} height={1080} fps={FPS} durationInFrames={f(SECONDS)} />);
