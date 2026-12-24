/**
 * What happened to an invoice, from the contract's own events. Every way of paying ends in one `payment_credited`
 * event and every refund in one `surplus_refunded`, so nothing is missed: wallet, W address, other chains, by hand.
 *
 * @typedef {"invoice.partial" | "invoice.paid" | "invoice.overpaid" | "invoice.refunded"} InvoiceEventType
 * @typedef {{ network: string, contract: string, invoice: string, amount: string, applied?: string, surplus?: string, via?: string, toDomain?: number | null, tx: string }} InvoiceEventData
 * @typedef {{ id: string, type: InvoiceEventType, created: string, data: InvoiceEventData }} InvoiceEvent
 */

/** The first topic of each event worth telling a business about. */
export const TOPICS = ["payment_credited", "surplus_refunded"];

/** The ledger a cursor points to. @param {string} cursor */
export const cursorLedger = (cursor) => Number(BigInt(cursor.split("-")[0]) >> 32n);

/**
 * The ledgers a Stellar server still has, if that is why it refused. It says the same thing about a place that has expired
 * and one it hasn't reached yet, so compare with `oldest` before giving up a place.
 * @param {unknown} e @returns {{ oldest: number, latest: number } | null}
 */
export function ledgerRange(e) {
  const m = /ledger range: (\d+) - (\d+)/.exec(/** @type {any} */ (e)?.message ?? "");
  return m && { oldest: Number(m[1]), latest: Number(m[2]) };
}

/** An enum without data arrives as ["Paid"]. @param {unknown} v */
const name = (v) => String(Array.isArray(v) ? v[0] : v).toLowerCase();

/**
 * `id` is the event's own id on Stellar, so it is the same on every retry, restart and machine.
 * `via` is how it was paid: "direct" (a Stellar wallet), "cctp" (another chain) or "attributed" (the invoice's W address).
 * @param {string} network
 * @param {{ id: string, contract: string, tx: string, at: string, topic: any[], value: any }} ev topic and value already decoded
 * @returns {InvoiceEvent | null}
 */
export function invoiceEvent(network, ev) {
  const [kind, invoice] = ev.topic;
  if (!TOPICS.includes(kind)) return null;
  const v = ev.value;
  const data = { network, contract: ev.contract, invoice: String(invoice), amount: String(v.amount), tx: ev.tx };
  if (kind === "surplus_refunded") {
    return { id: ev.id, type: "invoice.refunded", created: ev.at, data: { ...data, toDomain: v.domain ?? null } };
  }
  const type = /** @type {InvoiceEventType} */ (`invoice.${name(v.status)}`);
  return { id: ev.id, type, created: ev.at, data: { ...data, applied: String(v.applied), surplus: String(v.surplus), via: name(v.source) } };
}
