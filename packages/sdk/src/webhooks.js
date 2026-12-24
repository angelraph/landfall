/**
 * Signed notifications.
 *
 *   POST <your url>
 *   Landfall-Event-Id: <the event's id on Stellar>      the same on every retry: use it to ignore repeats
 *   Landfall-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256(secret, `${t}.${body}`)>
 *   { "id", "type": "invoice.paid" | "invoice.partial" | "invoice.overpaid" | "invoice.refunded", "created", "data" }
 */
import { createHmac, timingSafeEqual } from "node:crypto";

/** @param {string} secret @param {string} body @param {number} [t] */
export function signWebhook(secret, body, t = Math.floor(Date.now() / 1000)) {
  return `t=${t},v1=${createHmac("sha256", secret).update(`${t}.${body}`).digest("hex")}`;
}

/**
 * True if the notification came from someone holding `secret`, less than five minutes ago.
 * `rawBody` must be the exact text received, before JSON.parse.
 * @param {string} rawBody @param {string | undefined | null} header @param {string} secret
 */
export function verifyWebhook(rawBody, header, secret) {
  if (!secret) throw new Error("verifyWebhook needs your webhook secret.");
  const m = /^t=(\d+),v1=([0-9a-f]{64})$/.exec(header ?? "");
  if (!m || Math.abs(Date.now() / 1000 - Number(m[1])) > 300) return false;
  const expected = createHmac("sha256", secret).update(`${m[1]}.${rawBody}`).digest();
  return timingSafeEqual(expected, Buffer.from(m[2], "hex"));
}

/**
 * Send one event. Tries five times, waiting 1, 2, 4 and 8 seconds, and throws if none was accepted.
 * @param {string} url @param {string} secret @param {import("./events.js").InvoiceEvent} event
 */
export async function deliver(url, secret, event) {
  if (!secret) throw new Error("Unsigned notifications could be forged: set a webhook secret.");
  const body = JSON.stringify(event);
  for (let attempt = 0; ; attempt++) {
    try {
      const r = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json", "landfall-event-id": event.id, "landfall-signature": signWebhook(secret, body) },
        body,
        redirect: "error",
        signal: AbortSignal.timeout(10_000),
      });
      if (!r.ok) throw new Error(`http ${r.status}`);
      return;
    } catch (e) {
      if (attempt >= 4) throw e;
      await new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** attempt));
    }
  }
}
