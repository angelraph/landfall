/**
 * Merchant notifications. Set WEBHOOK_URL and WEBHOOK_SECRET, and the relayer posts one signed event for every payment
 * and every refund, however it was made. They are read from the contract's own events rather than from what this relayer
 * did, so direct payments and refunds started on Desk are included. The format and signature are in
 * packages/sdk/src/webhooks.js.
 *
 * An event that no try could deliver is kept: the saved place only moves past it once the merchant's server accepts it.
 */
import { scValToNative, xdr } from "@stellar/stellar-sdk/base";
import type { Server } from "@stellar/stellar-sdk/rpc";
import { TOPICS, invoiceEvent } from "../../../packages/sdk/src/events.js";
import { deliver } from "../../../packages/sdk/src/webhooks.js";

export const WEBHOOK_URL = process.env.WEBHOOK_URL;
const SECRET = process.env.WEBHOOK_SECRET ?? "";
if (WEBHOOK_URL && !SECRET) throw new Error("WEBHOOK_URL is set without WEBHOOK_SECRET: unsigned events could be forged.");

type Reader = Pick<Server, "getEvents" | "getLatestLedger">;
type Options = { contract: string; network: string; cursor: string | null; log: (m: string) => void; save: (cursor: string) => void };

const cursorLedger = (cursor: string) => Number(BigInt(cursor.split("-")[0]) >> 32n);

/** Deliver everything new since `cursor`, in order. Throws, keeping the place, if one can't be delivered. */
export async function notifyPass(rpc: Reader, { contract, network, cursor, log, save }: Options) {
  const topics = TOPICS.map((t) => [xdr.ScVal.scvSymbol(t).toXDR("base64"), "*"]);
  const filters = [{ type: "contract" as const, contractIds: [contract], topics }];
  const from = async (startLedger: number) => rpc.getEvents({ startLedger, filters, limit: 100 });
  let res;
  if (cursor) {
    try {
      res = await rpc.getEvents({ cursor, filters, limit: 100 });
    } catch (e) {
      // Only an expired cursor loses our place; a rate limit or outage must not.
      const oldest = /ledger range: (\d+)/.exec((e as { message?: string })?.message ?? "")?.[1];
      if (!oldest) throw e;
      log(`webhooks: saved place has expired; re-reading from ledger ${oldest}`);
      res = await from(Number(oldest) + 100);
    }
  } else {
    res = await from((await rpc.getLatestLedger()).sequence - 60);
  }
  for (;;) {
    for (const ev of res.events) {
      const event = invoiceEvent(network, {
        id: ev.id,
        contract,
        tx: ev.txHash,
        at: ev.ledgerClosedAt,
        topic: ev.topic.map((t) => scValToNative(t)),
        value: scValToNative(ev.value),
      });
      if (!event) continue;
      await deliver(WEBHOOK_URL!, SECRET, event);
      log(`webhook delivered: ${event.type} #${event.data.invoice} ${event.id}`);
      save(ev.id); // an event's id is also a cursor, so a restart in the middle of a page repeats nothing
    }
    save(res.cursor);
    if (res.events.length < 100 && cursorLedger(res.cursor) >= res.latestLedger) return;
    res = await rpc.getEvents({ cursor: res.cursor, filters, limit: 100 });
  }
}
