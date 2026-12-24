/** @param {string} secret @param {string} body @param {number} [t] */
export declare function signWebhook(secret: string, body: string, t?: number): string;
/**
 * True if the notification came from someone holding `secret`, less than five minutes ago.
 * `rawBody` must be the exact text received, before JSON.parse.
 * @param {string} rawBody @param {string | undefined | null} header @param {string} secret
 */
export declare function verifyWebhook(rawBody: string, header: string | undefined | null, secret: string): boolean;
/**
 * Send one event. Tries five times, waiting 1, 2, 4 and 8 seconds, and throws if none was accepted.
 * @param {string} url @param {string} secret @param {import("./events.js").InvoiceEvent} event
 */
export declare function deliver(url: string, secret: string, event: import("./events.js").InvoiceEvent): Promise<void>;
