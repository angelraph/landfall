import "server-only";
import { StrKey, scValToNative } from "@stellar/stellar-sdk/base";
import { CHAINS, DAY, FACTORY_ABI, NET, reader, recentLogs } from "./chains";
import { advance, attestation, isServed, nonceOf, recentEvents, symbol } from "./settle";
import { address, bytes, view } from "./stellar";
import type { Hex } from "viem";

/** Only the newest unsettled moves are checked on each run; a run every few minutes sees them all. */
const MAX_MOVES = 60;
/** The contracts that issued an invoice most recently, whose direct Stellar payments are looked for. */
const MAX_ACCOUNTS = 100;
/** Stop starting new work after this long, so the request ends inside its limit. */
const BUDGET_MS = 35_000;

/**
 * Finishes payments and refunds whose page was closed: money already on its way to Stellar, direct transfers not yet
 * credited, and refunds not yet delivered. A deposit still sitting at an address made for a refund address can't be
 * found from here, because the address can't be worked back to its invoice; it moves when the pay page is opened again.
 */
export async function sweep() {
  const started = Date.now();
  const found = new Set<string>();
  const problems: string[] = [];
  const look = async (what: string, find: () => Promise<void>) => {
    try {
      await find();
    } catch (e) {
      problems.push(`${what}: ${(e instanceof Error ? e.message : String(e)).split("\n")[0].slice(0, 120)}`);
    }
  };

  await Promise.all([
    ...CHAINS.map((c) =>
      look(c.name, async () => {
        const logs = await recentLogs(c, DAY, (range) =>
          reader(c).getContractEvents({ address: NET.depot!.factory as Hex, abi: FACTORY_ABI, eventName: "DepotFlushed", ...range }),
        );
        await Promise.all(
          logs.slice(-MAX_MOVES).map(async (l) => {
            const m = await attestation(c.domain, l.transactionHash);
            if (!m || (await view(NET.cctp.messageTransmitter, "is_nonce_used", bytes(nonceOf(m.message))))) return;
            found.add(`${StrKey.encodeContract(Buffer.from(l.args.landfall!.slice(2), "hex"))}:${l.args.invoiceId}`);
          }),
        );
      }),
    ),
    look("direct transfers", async () => {
      // There are too many USDC transfers to read them all, so ask only about contracts that issued an invoice lately.
      const created = await recentEvents(null, [[symbol("invoice_created"), "*"]], 6 * DAY);
      const accounts = [...new Set(created.map((ev) => String(ev.contractId)))].slice(-MAX_ACCOUNTS);
      for (let i = 0; i < accounts.length; i += 25) {
        const topics = accounts.slice(i, i + 25).map((a) => [symbol("transfer"), "*", address(a).toXDR("base64"), "*"]);
        for (const ev of await recentEvents(NET.usdc, topics, DAY)) {
          const v = scValToNative(ev.value);
          if (v && typeof v === "object" && v.to_muxed_id !== undefined) found.add(`${scValToNative(ev.topic[2])}:${v.to_muxed_id}`);
        }
      }    }),
    look("refunds", async () => {
      for (const ev of await recentEvents(null, [[symbol("surplus_refunded"), "*"]], DAY)) {
        found.add(`${ev.contractId}:${scValToNative(ev.topic[1])}`);
      }
    }),
  ]);

  const done: { account: string; id: number; status: string; waiting: string[] }[] = [];
  const queue = [...found];
  const total = queue.length;
  const worker = async () => {
    for (let key = queue.shift(); key && Date.now() - started < BUDGET_MS; key = queue.shift()) {
      const [account, n] = key.split(":");
      const id = Number(n);
      if (!Number.isSafeInteger(id) || id < 1) continue;
      await look(`invoice ${id}`, async () => {
        if (!(await isServed(account))) return;
        const p = await advance(account, id);
        done.push({ account, id, status: p.status, waiting: p.waiting });
      });
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  return { found: total, checked: done, problems, seconds: Math.round((Date.now() - started) / 1000) };
}