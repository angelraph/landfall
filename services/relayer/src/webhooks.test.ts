/**
 * Notifications from contract events to a merchant's server: payments of every kind and refunds arrive once each, and an
 * outage delays them instead of losing them. The signature itself is tested in packages/sdk. Run: npm test
 */
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { nativeToScVal, xdr } from "@stellar/stellar-sdk/base";
import { verifyWebhook } from "../../../packages/sdk/src/webhooks.js";

const CONTRACT = "CCUW74VFMZNN52XYMT6GFK24S5FATTFRKSRM2M4FUK5YWZUJRTPYM4SO";
const LEDGER = 1000;
const id = (n: number) => `${((BigInt(LEDGER) << 32n) | BigInt(n)).toString().padStart(19, "0")}-0000000000`;

const sym = (s: string) => xdr.ScVal.scvSymbol(s);
const unit = (s: string) => xdr.ScVal.scvVec([sym(s)]);
const i128 = (n: number) => nativeToScVal(BigInt(n), { type: "i128" });
const map = (o: Record<string, xdr.ScVal>) => xdr.ScVal.scvMap(Object.entries(o).map(([k, val]) => new xdr.ScMapEntry({ key: sym(k), val })));
const credited = (n: number, source: string, status: string, surplus = 0) => ({
  id: id(n),
  txHash: `tx${n}`,
  ledgerClosedAt: "2026-12-24T09:00:00Z",
  topic: [sym("payment_credited"), nativeToScVal(7n, { type: "u64" })],
  value: map({ amount: i128(10 + surplus), applied: i128(10), source: unit(source), status: unit(status), surplus: i128(surplus) }),
});
const EVENTS = [
  credited(1, "Direct", "Partial"),
  credited(2, "Attributed", "Paid"),
  credited(3, "Cctp", "Overpaid", 5),
  {
    ...credited(4, "", ""),
    topic: [sym("surplus_refunded"), nativeToScVal(7n, { type: "u64" })],
    value: map({ amount: i128(5), domain: nativeToScVal(6, { type: "u32" }) }),
  },
];
/** Answers like Stellar's RPC: events strictly after the cursor. */
const rpc = {
  getLatestLedger: async () => ({ sequence: LEDGER }),
  getEvents: async ({ cursor }: { cursor?: string }) => ({
    events: EVENTS.filter((e) => !cursor || e.id > cursor),
    cursor: `${(((BigInt(LEDGER) + 1n) << 32n) - 1n).toString().padStart(19, "0")}-4294967295`,
    latestLedger: LEDGER,
  }),
} as never;

test("every payment and refund is delivered once, signed, across an outage and a restart", async () => {
  const got: { id: string; type: string; signed: boolean }[] = [];
  let down = false;
  const server = createServer((req, res) => {
    let body = "";
    req.on("data", (d) => (body += d));
    req.on("end", () => {
      if (down) return void res.writeHead(503).end();
      const e = JSON.parse(body);
      got.push({ id: e.id, type: e.type, signed: verifyWebhook(body, String(req.headers["landfall-signature"]), "test-secret") });
      if (got.length === 2) down = true; // the server goes down after the second event
      res.writeHead(200).end();
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  process.env.WEBHOOK_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}/hook`;
  process.env.WEBHOOK_SECRET = "test-secret";
  const { notifyPass } = await import("./webhooks.js");

  let saved: string | null = null;
  const pass = () => notifyPass(rpc, { contract: CONTRACT, network: "testnet", cursor: saved, log: () => {}, save: (c) => (saved = c) });

  await assert.rejects(pass(), /http 503/);
  assert.equal(saved, id(2), "the place stays at the last delivered event");
  down = false;
  await pass(); // as after a restart: only the saved place is carried over
  await pass(); // and nothing is repeated
  server.close();
  server.closeAllConnections();

  assert.deepEqual(got.map((g) => g.type), ["invoice.partial", "invoice.paid", "invoice.overpaid", "invoice.refunded"]);
  assert.deepEqual(got.map((g) => g.id), EVENTS.map((e) => e.id));
  assert.ok(got.every((g) => g.signed));
});
