"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { activeNetwork as net, useQueryParam, withNetwork } from "@/lib/hooks";
import { useVerifiedWords } from "@/lib/invoice-link";
import { isGenuine, readInvoice, usdc, type InvoiceView } from "@/lib/stellar";
import { invoiceWAddress } from "@/lib/strkey";
import { ActivityFeed } from "./activity-feed";
import { LogoMark } from "./logo";
import { StatusPill } from "./ui";

/** Circle's numbers for the networks a refund can return to. */
const REFUND_CHAIN: Record<number, string> = { 0: "Ethereum", 1: "Avalanche", 2: "Optimism", 3: "Arbitrum", 6: "Base", 7: "Polygon" };

export function Receipt() {
  const q = useQueryParam("id");
  const id = q ? Number(q) : q === null ? 1 : null;
  const [inv, setInv] = useState<InvoiceView | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [genuine, setGenuine] = useState(true);

  useEffect(() => {
    let alive = true;
    isGenuine(net, net.landfall!)
      .then((g) => alive && setGenuine(g))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!id) return;
    let alive = true;
    readInvoice(net, id)
      .then((v) => alive && setInv(v))
      .catch(() => alive && setErr(`Invoice #${id} was not found on ${net.label.toLowerCase()}.`));
    return () => {
      alive = false;
    };
  }, [id]);

  const words = useVerifiedWords(inv?.reference);

  if (err) return <p className="rounded-3xl border border-line bg-white p-8 text-[15px] text-rose">{err}</p>;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
      {genuine ? null : (
        <p role="alert" className="rounded-2xl bg-rose/10 p-4 text-[14.5px] font-medium text-ink lg:col-span-2">
          Don&apos;t rely on this receipt. The account in this link was not opened by Landfall, so what it says about itself can&apos;t be trusted.
        </p>
      )}
      <article className="relative overflow-hidden rounded-3xl border border-line bg-white p-6 shadow-[0_30px_80px_-50px_rgba(10,31,68,0.4)] sm:p-8">
        <div className="pointer-events-none absolute -right-20 -top-20 h-60 w-60 rounded-full bg-teal/10 blur-3xl" />
        <div className="relative flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <LogoMark className="h-7 w-7" />
            <span className="text-[13px] font-semibold tracking-[0.2em] text-ink">RECEIPT</span>
          </div>
          {inv ? <StatusPill status={inv.status} /> : <span className="h-5 w-16 animate-pulse rounded-full bg-line" />}
        </div>
        <p className="relative mt-8 font-mono text-[13px] text-slate">Invoice #{id ? String(id).padStart(4, "0") : "…"}</p>
        {words ? (
          <div className="relative mt-3">
            <p className="break-words text-[20px] font-semibold tracking-tight text-ink">{words.what}</p>
            <p className="mt-0.5 break-words text-[14px] text-slate">From {words.from}</p>
          </div>
        ) : null}
        <p className="relative mt-2 text-[40px] font-semibold tracking-tight text-ink tabular-nums">
          {inv ? usdc(inv.amount) : "-"} <span className="text-[18px] font-medium text-slate">USDC</span>
        </p>
        <dl className="relative mt-8 divide-y divide-line border-y border-line text-[14px]">
          {[
            ["Received", inv ? `${usdc(inv.received)} USDC` : "-"],
            ["Paid towards the invoice", inv ? `${usdc(inv.applied)} USDC` : "-"],
            ["Extra, kept apart", inv ? `${usdc(inv.surplus)} USDC` : "-"],
            ["Sent back to the customer", inv ? `${usdc(inv.refunded)} USDC` : "-"],
            ["Extra money can go back to", inv ? (inv.hasRefundRoute ? (REFUND_CHAIN[inv.refundDomain] ?? `the sending network (${inv.refundDomain})`) : "A Stellar wallet") : "-"],
            [
              "Created",
              inv?.createdAt
                ? new Date(inv.createdAt * 1000).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })
                : "-",
            ],
            ["Fingerprint of the description", inv ? `${inv.reference.slice(0, 16)}…` : "-"],
          ].map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 py-3">
              <dt className="text-slate">{k}</dt>
              <dd className="text-right font-medium text-ink tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
        {id ? (
          <div className="relative mt-6">
            <p className="text-[12px] text-slate">This invoice&apos;s own address on Stellar</p>
            <p className="mt-1 break-all font-mono text-[12px] text-ink">{invoiceWAddress(net.landfall!, id)}</p>
          </div>
        ) : null}
        <div className="relative mt-8 flex flex-wrap gap-2">
          {inv && (inv.status === "Open" || inv.status === "Partial") ? (
            <Link href={withNetwork(`/pay?id=${id}`)} className="rounded-full bg-ink px-4 py-2 text-[13.5px] font-medium text-white">
              Pay this invoice
            </Link>
          ) : null}
          <a
            href={`${net.explorer}/contract/${net.landfall}`}
            target="_blank"
            rel="noreferrer"
            className="rounded-full border border-line px-4 py-2 text-[13.5px] font-medium text-ink hover:bg-mist"
          >
            Contract on explorer ↗
          </a>
        </div>
      </article>

      <section className="overflow-hidden rounded-3xl border border-line bg-white">
        <div className="border-b border-line px-5 py-4">
          <h2 className="text-[16px] font-semibold text-ink">History</h2>
          <p className="text-[12.5px] text-slate">Every step of this invoice, each linked to its public transaction</p>
        </div>
        {id ? <ActivityFeed filterId={id} limit={50} /> : null}
      </section>
    </div>
  );
}
