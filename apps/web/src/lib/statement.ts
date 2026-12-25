/**
 * Proof of income. A business chooses which paid invoices to show, and the link carries what each was for. The reader's
 * browser checks every line against the chain: the amount and status come from the contract, and the words must match the
 * fingerprint stored when the invoice was made. The list travels after #, which browsers never send to a server.
 */
import { NETWORKS, type NetworkConfig, type NetworkId } from "./config";
import { wordsMatch, type Words } from "./invoice-link";
import { isGenuine, readContract, readInvoicesById, type InvoiceView } from "./stellar";

export type Shared = { net: NetworkId; account: string; name: string; items: { id: number; words: Words | null }[] };
export type Line = { invoice: InvoiceView; words: Words | null; /** null: nothing was shared to compare. */ matches: boolean | null };
export type Checked = { genuine: boolean; owner: string; lines: Line[]; missing: number[]; total: bigint; from: number; to: number };

export const MAX_LINES = 60;

const b64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64 = (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)));

export function statementLink(s: Shared): string {
  const i = s.items.map(({ id, words: w }) => (w ? [id, w.from, w.what, w.key ?? ""] : [id]));
  return `/statement#s=${b64(JSON.stringify({ n: s.net, m: s.account, b: s.name, i }))}`;
}

/** Anyone can write a link, so nothing in it is trusted: only its shape is read here. */
export function parseStatement(hash: string): Shared | null {
  try {
    const raw = new URLSearchParams(hash.replace(/^#/, "")).get("s");
    if (!raw) return null;
    const j = JSON.parse(unb64(raw)) as { n: string; m: string; b: string; i: [number, string?, string?, string?][] };
    if (!Object.hasOwn(NETWORKS, j.n) || !/^C[A-Z2-7]{55}$/.test(j.m) || !Array.isArray(j.i)) return null;
    const seen = new Set<number>();
    const items = j.i.slice(0, MAX_LINES).flatMap(([id, from, what, key]) => {
      // The same invoice listed twice would count twice.
      if (!Number.isSafeInteger(id) || id < 1 || seen.has(id)) return [];
      seen.add(id);
      return [{ id, words: from || what ? { from: String(from ?? "").slice(0, 200), what: String(what ?? "").slice(0, 400), ...(key ? { key: String(key).slice(0, 64) } : {}) } : null }];
    });
    return items.length ? { net: j.n as NetworkId, account: j.m, name: String(j.b ?? "").slice(0, 80), items } : null;
  } catch {
    return null;
  }
}

export async function checkStatement(s: Shared): Promise<Checked> {
  const net: NetworkConfig = { ...NETWORKS[s.net], landfall: s.account };
  const [genuine, snap, invoices] = await Promise.all([isGenuine(net, s.account), readContract(net, 0), readInvoicesById(net, s.items.map((i) => i.id))]);
  const lines: Line[] = [];
  const missing: number[] = [];
  for (const { id, words } of s.items) {
    const invoice = invoices.find((i) => i.id === id);
    if (!invoice) missing.push(id);
    else lines.push({ invoice, words, matches: words ? await wordsMatch(words, invoice.reference) : null });
  }
  lines.sort((a, b) => b.invoice.createdAt - a.invoice.createdAt);
  const dates = lines.map((l) => l.invoice.createdAt);
  return {
    genuine,
    owner: snap.owner,
    lines,
    missing,
    // `applied` is what paid the invoice: extra money that was, or will be, sent back isn't income.
    total: lines.reduce((t, l) => t + l.invoice.applied, 0n),
    from: Math.min(...dates),
    to: Math.max(...dates),
  };
}
