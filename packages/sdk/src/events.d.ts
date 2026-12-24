/**
 * What happened to an invoice, from the contract's own events. Every way of paying ends in one `payment_credited`
 * event and every refund in one `surplus_refunded`, so nothing is missed: wallet, W address, other chains, by hand.
 *
 * @typedef {"invoice.partial" | "invoice.paid" | "invoice.overpaid" | "invoice.refunded"} InvoiceEventType
 * @typedef {{ network: string, contract: string, invoice: string, amount: string, applied?: string, surplus?: string, via?: string, toDomain?: number | null, tx: string }} InvoiceEventData
 * @typedef {{ id: string, type: InvoiceEventType, created: string, data: InvoiceEventData }} InvoiceEvent
 */
export type InvoiceEventType = "invoice.partial" | "invoice.paid" | "invoice.overpaid" | "invoice.refunded";
export type InvoiceEventData = {
    network: string;
    contract: string;
    invoice: string;
    amount: string;
    applied?: string;
    surplus?: string;
    via?: string;
    toDomain?: number | null;
    tx: string;
};
export type InvoiceEvent = {
    id: string;
    type: InvoiceEventType;
    created: string;
    data: InvoiceEventData;
};
/** The first topic of each event worth telling a business about. */
export declare const TOPICS: string[];
/** The ledger a cursor points to. @param {string} cursor */
export declare const cursorLedger: (cursor: string) => number;
/**
 * The ledgers a Stellar server still has, if that is why it refused. It says the same thing about a place that has expired
 * and one it hasn't reached yet, so compare with `oldest` before giving up a place.
 * @param {unknown} e @returns {{ oldest: number, latest: number } | null}
 */
export declare function ledgerRange(e: unknown): {
    oldest: number;
    latest: number;
} | null;
/**
 * `id` is the event's own id on Stellar, so it is the same on every retry, restart and machine.
 * `via` is how it was paid: "direct" (a Stellar wallet), "cctp" (another chain) or "attributed" (the invoice's W address).
 * @param {string} network
 * @param {{ id: string, contract: string, tx: string, at: string, topic: any[], value: any }} ev topic and value already decoded
 * @returns {InvoiceEvent | null}
 */
export declare function invoiceEvent(network: string, ev: {
    id: string;
    contract: string;
    tx: string;
    at: string;
    topic: any[];
    value: any;
}): InvoiceEvent | null;
