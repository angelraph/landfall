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
