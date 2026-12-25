"use client";

/**
 * Invoice links. What the invoice is for travels in the part of the link after #, which browsers never send to a
 * server; the chain stores only a SHA-256 of it, so a reader can check that the words match the invoice. A random key
 * goes into the link and the hash too. Without it, anyone could guess common words and compare hashes.
 */
import { useEffect, useState } from "react";
import type { NetworkConfig } from "./config";
import { signAndSend, type TxStep } from "./wallet";

export type Words = { from: string; what: string; key?: string };

const text = (w: Words) => `${w.from.trim()}\n${w.what.trim()}${w.key ? `\n${w.key}` : ""}`;
/** Words nobody can confirm by guessing: 128 random bits that only the link carries. */
export const privateWords = (from: string, what: string): Words => ({ from: from.trim(), what: what.trim(), key: hex(crypto.getRandomValues(new Uint8Array(16))) });

async function sha256(s: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
}
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");

/** /pay?m=…&id=…#from=…&for=… (or /receipt). `account` is left out for the project's own contract. */
export function invoiceLink(page: "/pay" | "/receipt" | "/desk", net: NetworkConfig, account: string | null, id?: number, words?: Words | null) {
  const q = new URLSearchParams();
  if (account) q.set("m", account);
  if (id) q.set("id", String(id));
  q.set("net", net.id);
  const h = words ? `#${new URLSearchParams({ from: words.from.trim(), for: words.what.trim(), ...(words.key ? { k: words.key } : {}) })}` : "";
  return `${page}?${q}${h}`;
}

/** Create an invoice whose on-chain reference is the hash of `words`. `amount` has 7 decimals, `due` is in seconds. */
export async function createInvoice(
  net: NetworkConfig,
  owner: string,
  account: string,
  amount: bigint,
  due: number,
  words: Words,
  onStep?: (s: TxStep) => void,
): Promise<{ id: number; hash: string }> {
  const reference = await sha256(text(words));
  const { hash, value } = await signAndSend(
    net,
    owner,
    account,
    "create_invoice",
    (b) => [b.nativeToScVal(amount, { type: "i128" }), b.nativeToScVal(due, { type: "u64" }), b.xdr.ScVal.scvBytes(reference)],
    onStep,
  );
  return { id: Number(value), hash };
}

const KEY = "landfall.words";
const saved = (): Record<string, Words> => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}");
  } catch {
    return {};
  }
};
/** Keep an invoice's words in the browser that wrote it, so its list and links stay readable there. */
export function rememberWords(account: string, id: number, words: Words) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...saved(), [`${account}:${id}`]: words }));
  } catch {
    /* storage blocked: the words are still in the link */
  }
}
export const wordsFor = (account: string, id: number): Words | null => saved()[`${account}:${id}`] ?? null;

/** Are these the words an invoice was made with? */
export const wordsMatch = async (w: Words, reference: string) => hex(await sha256(text(w))) === reference;

/** The words in this page's link, once they are confirmed to be the ones the invoice was created with. */
export function useVerifiedWords(reference: string | undefined): Words | null {
  const [words, setWords] = useState<Words | null>(null);
  useEffect(() => {
    setWords(null);
    if (!reference) return;
    const p = new URLSearchParams(window.location.hash.slice(1));
    const w: Words = { from: (p.get("from") ?? "").slice(0, 200), what: (p.get("for") ?? "").slice(0, 400) };
    const key = p.get("k");
    if (key) w.key = key.slice(0, 64);
    if (!w.from && !w.what) return;
    let alive = true;
    sha256(text(w)).then((h) => alive && hex(h) === reference && setWords(w));
    return () => {
      alive = false;
    };
  }, [reference]);
  return words;
}
