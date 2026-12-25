"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { NETWORKS } from "@/lib/config";
import { checkStatement, parseStatement, statementLink, type Checked, type Shared } from "@/lib/statement";
import { usdc } from "@/lib/stellar";
import { shortAddr } from "@/lib/strkey";
import { LogoMark } from "./logo";
import { ButtonLink, Check, StatusPill } from "./ui";

const day = (s: number) => new Date(s * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
/** The project's own three paid invoices on mainnet. */
const EXAMPLE = statementLink({ net: "mainnet", account: NETWORKS.mainnet.landfall!, name: "Landfall's own account", items: [3, 2, 1].map((id) => ({ id, words: null })) });

export function Statement() {
  const [shared, setShared] = useState<Shared | null | undefined>(undefined);
  const [checked, setChecked] = useState<Checked | null>(null);
  const [err, setErr] = useState(false);

  useEffect(() => {
    let run = 0;
    const read = () => {
      const mine = ++run;
      const s = parseStatement(window.location.hash);
      setShared(s);
      setChecked(null);
      setErr(false);
      if (s)
        checkStatement(s)
          .then((c) => mine === run && setChecked(c))
          .catch(() => mine === run && setErr(true));
    };
    read();
    window.addEventListener("hashchange", read);
    return () => {
      run = -1;
      window.removeEventListener("hashchange", read);
    };
  }, []);

  if (shared === undefined) return <div className="h-80 animate-pulse rounded-3xl bg-line/60" />;
  if (shared === null)
    return (
      <div className="rounded-3xl border border-line bg-white p-6 sm:p-10">
        <h2 className="text-[22px] font-semibold tracking-tight text-ink">Make one from your Desk</h2>
        <ol className="mt-4 max-w-xl space-y-2.5 text-[15.5px] leading-relaxed text-slate">
          <li>1. On your Desk, find “Proof of income” and tick the paid invoices you want to show.</li>
          <li>2. Copy the link and send it to whoever asked: a landlord, a bank, an embassy.</li>
          <li>3. They open it and see every amount checked in front of them. They don&apos;t need an account.</li>
        </ol>
        <div className="mt-7 flex flex-wrap gap-3">
          <ButtonLink href="/desk">Open your Desk</ButtonLink>
          {/* A plain link: the example only differs after #, which the page listens for. */}
          <a href={EXAMPLE} className="inline-flex h-11 items-center rounded-full px-5 text-[14.5px] font-medium text-ink hairline hover:bg-mist">
            See an example
          </a>
        </div>
      </div>
    );

  const net = NETWORKS[shared.net];
  const test = shared.net === "testnet";
  const wrong = checked ? checked.lines.filter((l) => l.matches === false).length + checked.missing.length : 0;
  const ok = checked && checked.genuine && !wrong;

  return (
    <article className="overflow-hidden rounded-3xl border border-line bg-white shadow-[0_30px_80px_-50px_rgba(10,31,68,0.4)] print:rounded-none print:border-0 print:shadow-none">
      {test ? (
        <p className="bg-amber/15 px-6 py-3 text-center text-[14px] font-medium text-[#7a4d0c]">Test money. This is a trial of the feature, not proof of income.</p>
      ) : null}
      <header className="flex flex-col gap-6 p-6 sm:flex-row sm:items-start sm:justify-between sm:p-9">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <LogoMark className="h-7 w-7" />
            <span className="text-[13px] font-semibold tracking-[0.2em] text-ink">STATEMENT</span>
          </div>
          <h2 className="mt-6 break-words text-[26px] font-semibold tracking-tight text-ink sm:text-[30px]">{shared.name || "A business on Landfall"}</h2>
          <p className="mt-1 text-[14px] text-slate">{checked?.lines.length ? day(checked.from) === day(checked.to) ? `Invoices from ${day(checked.from)}` : `Invoices from ${day(checked.from)} to ${day(checked.to)}` : "Reading the public record…"}</p>
        </div>
        <div className="sm:text-right">
          <p className="text-[13px] text-slate">Received for these invoices</p>
          <p className="mt-1 text-[38px] font-semibold leading-none tracking-tight text-ink tabular-nums">{checked ? `$${usdc(checked.total)}` : "…"}</p>
          <p className="mt-2 text-[13px] text-slate">in USDC, a digital dollar</p>
        </div>
      </header>

      <div className="px-6 sm:px-9" aria-live="polite">
        {err ? (
          <p className="rounded-2xl bg-amber/12 p-4 text-[14.5px] text-ink">Stellar&apos;s public nodes didn&apos;t answer, so nothing is checked yet. Reload to try again.</p>
        ) : checked ? (
          <p className={`flex items-start gap-3 rounded-2xl p-4 text-[14.5px] leading-relaxed text-ink ${ok ? "bg-teal/10" : "bg-rose/10"}`}>
            {ok ? <Check className="mt-1 h-4 w-4 shrink-0 text-[#078a71]" /> : null}
            <span>
              {ok
                ? "Checked just now by your own browser. Every amount below is on Stellar's public record, and every description shown is the one written when the invoice was made."
                : !checked.genuine
                  ? "Don't rely on this. The account in this link was not opened by Landfall, so what it says about itself can't be trusted."
                  : `Something here doesn't match the public record: ${wrong} ${wrong === 1 ? "line has" : "lines have"} been changed or don't exist.`}
            </span>
          </p>
        ) : (
          <p className="rounded-2xl bg-mist p-4 text-[14.5px] text-slate">Checking each invoice…</p>
        )}
      </div>

      <ul className="mt-6 divide-y divide-line border-y border-line">
        {(checked?.lines ?? []).map(({ invoice: i, words, matches }) => (
          <li key={i.id} className="flex items-start justify-between gap-4 px-6 py-4 sm:px-9">
            <div className="min-w-0">
              <p className={`break-words text-[15.5px] font-medium ${matches === false ? "text-rose" : "text-ink"}`}>
                {matches === false ? "This description was changed" : words ? words.what : `Invoice ${i.id}`}
              </p>
              <p className="mt-0.5 text-[13px] text-slate">
                {day(i.createdAt)}
                {words ? `, invoice ${i.id}` : ", description not shared"}
                {matches && words && words.from !== shared.name ? `, from ${words.from}` : ""}
              </p>
            </div>
            <div className="shrink-0 text-right">
              <p className="text-[15.5px] font-semibold text-ink tabular-nums">${usdc(i.applied)}</p>
              <p className="mt-1">
                <StatusPill status={i.status} />
              </p>
            </div>
          </li>
        ))}
        {checked?.missing.map((id) => (
          <li key={id} className="px-6 py-4 text-[14.5px] text-rose sm:px-9">
            Invoice {id} doesn&apos;t exist.
          </li>
        ))}
      </ul>

      <footer className="grid gap-6 p-6 text-[13.5px] leading-relaxed text-slate sm:p-9 md:grid-cols-2">
        <div>
          <h3 className="font-semibold text-ink">What this proves</h3>
          <p className="mt-1.5">These invoices were made on these dates, and this much USDC arrived for them in an account that only its owner can withdraw from.</p>
          <p className="mt-2">
            Account{" "}
            <a href={`${net.explorer}/contract/${shared.account}`} target="_blank" rel="noreferrer" className="text-navy-700 underline">
              {shortAddr(shared.account, 6, 6)}
            </a>
            {checked ? `, owner ${shortAddr(checked.owner, 6, 6)}` : ""}
          </p>
        </div>
        <div>
          <h3 className="font-semibold text-ink">What it doesn&apos;t prove</h3>
          <p className="mt-1.5">Who the customers were, or who owns the account. People choose their own business name, can leave invoices out, and could pay themselves. Ask for the contract or a bank statement too if you need to be sure.</p>
        </div>
        <div className="flex flex-wrap gap-3 print:hidden md:col-span-2">
          <button type="button" onClick={() => window.print()} className="h-11 rounded-full bg-ink px-5 text-[14.5px] font-medium text-white hover:bg-navy-700">
            Print or save as PDF
          </button>
          <Link href="/try" className="inline-flex h-11 items-center rounded-full border border-line px-5 text-[14.5px] font-medium text-ink hover:bg-mist">
            What is Landfall?
          </Link>
        </div>
      </footer>
    </article>
  );
}
