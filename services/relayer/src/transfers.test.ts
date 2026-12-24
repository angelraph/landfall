/** Reading the event log on a busy network, from servers that disagree about how far it goes. Run: npm test */
import assert from "node:assert/strict";
import { test } from "node:test";
import { readForward } from "./transfers.js";

type Ask = { startLedger: number; endLedger: number };
/** A server with ledgers `oldest` to `latest` that refuses to read more than `most` at once. RPC errors are plain objects. */
const server = (events: number[], { oldest = 1, latest = 5_000, most = 10_000, claims = latest }: { oldest?: number; latest?: number; most?: number; claims?: number } = {}) =>
  ({
    getLatestLedger: async () => ({ sequence: claims }),
    getEvents: async ({ startLedger: a, endLedger: b }: Ask) => {
      if (a < oldest || a > latest) throw { code: -32600, message: `startLedger must be within the ledger range: ${oldest} - ${latest}` };
      if (b - a > most) throw { code: -32001, message: "request exceeded processing limit threshold" };
      return { events: events.filter((l) => l >= a && l < b && l <= latest).map((ledger) => ({ id: String(ledger), ledger })), latestLedger: latest, cursor: "" };
    },
  }) as never;

async function run(rpc: never, from: number, each = async () => true) {
  const seen = new Set<string>();
  const logs: string[] = [];
  let place = from;
  await readForward(rpc, { filters: [], from, each: async (ev) => (await each()) && !!seen.add(ev.id), save: (l) => (place = l), log: (m) => logs.push(m) });
  return { seen: [...seen], place, logs };
}

test("reads everything, in smaller steps when the server refuses", async () => {
  const r = await run(server([10, 2_500, 5_000], { most: 200 }), 1);
  assert.deepEqual(r.seen, ["10", "2500", "5000"]);
  assert.equal(r.place, 5_001);
});

test("a server that is behind does not lose the place", async () => {
  // The place is 4990 and this server ends at 4900. It used to look the same as an expired place, and days were read again.
  const r = await run(server([10], { latest: 4_900, claims: 5_000 }), 4_990);
  assert.deepEqual(r, { seen: [], place: 4_990, logs: [] });
  // It ends inside the step: go only as far as it could see.
  assert.equal((await run(server([], { latest: 4_980, claims: 5_000 }), 4_990)).place, 4_981);
});

test("says so when events are gone, and carries on from the oldest", async () => {
  const r = await run(server([2_000, 4_000], { oldest: 3_000 }), 500);
  assert.deepEqual(r.seen, ["4000"]);
  assert.match(r.logs.join(), /NOT checked/);
});

test("keeps the place when a payment could not be credited", async () => {
  const r = await run(server([4_990]), 4_990, async () => false);
  assert.deepEqual([r.seen, r.place], [[], 4_990]);
});
