/**
 * Merchant webhooks. Set WEBHOOK_URL (and WEBHOOK_SECRET) and the relayer POSTs one JSON event
 * each time it credits an invoice:
 *
 *   POST WEBHOOK_URL
 *   Landfall-Event-Id: <sha256 of the cause>         same id on every retry: use it to deduplicate
 *   Landfall-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256(secret, `${t}.${body}`)>
 *   { "id", "type": "invoice.paid" | "invoice.partial" | "invoice.overpaid" | …, "created", "data": { … } }
 *
 * Merchants verify it with verifyWebhook() (webhooks.test.ts, and the /integrate page). Delivery is retried 5 times with
 * backoff (1, 2, 4, 8, 16 s) without holding up the relayer loop.
 */
import { createHash, createHmac } from "node:crypto";

const URL_ = process.env.WEBHOOK_URL;
const SECRET = process.env.WEBHOOK_SECRET ?? "";
if (URL_ && !SECRET) throw new Error("WEBHOOK_URL is set without WEBHOOK_SECRET: unsigned events could be forged.");

export type InvoiceEvent = {
  network: string;
  invoice: string;
  status: string;
  received: string;
  applied: string;
  surplus: string;
  refunded: string;
  via: string;
  [k: string]: unknown;
};

export function signPayload(secret: string, body: string, t = Math.floor(Date.now() / 1000)): string {
  return `t=${t},v1=${createHmac("sha256", secret).update(`${t}.${body}`).digest("hex")}`;
}

export function notify(data: InvoiceEvent): Promise<void> {
  if (!URL_) return Promise.resolve();
  const id = createHash("sha256").update(JSON.stringify([data.network, data.invoice, data.via, data.sourceTx ?? data.stellarTx ?? ""])).digest("hex");
  const body = JSON.stringify({ id, type: `invoice.${String(data.status).toLowerCase()}`, created: new Date().toISOString(), data });
  void deliver(id, body, 0);
  return Promise.resolve();
}

async function deliver(id: string, body: string, attempt: number): Promise<void> {
  try {
    const r = await fetch(URL_!, {
      method: "POST",
      headers: { "content-type": "application/json", "landfall-event-id": id, "landfall-signature": signPayload(SECRET, body) },
      body,
      signal: AbortSignal.timeout(10_000),
    });
    if (r.ok) {
      console.log(`  webhook delivered (${r.status}) ${id.slice(0, 12)}…`);
      return;
    }
    throw new Error(`http ${r.status}`);
  } catch (e) {
    if (attempt >= 4) {
      console.log(`  webhook failed after 5 tries: ${e instanceof Error ? e.message : e}`);
      return;
    }
    await new Promise((res) => setTimeout(res, 1000 * 2 ** attempt));
    return deliver(id, body, attempt + 1);
  }
}
