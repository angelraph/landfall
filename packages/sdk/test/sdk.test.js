import assert from "node:assert/strict";
import { createServer } from "node:http";
import { test } from "node:test";
import { amountToSend, fromUnits, payLink, privateWords, referenceFor, toUnits, wAddress } from "../src/index.js";
import { invoiceEvent } from "../src/events.js";
import { deliver, signWebhook, verifyWebhook } from "../src/webhooks.js";

const MAINNET = "CDQDZ4RISU3XMMEXQGJPZKHQI2WPDEA7IYJQLWDBX2KNF54OWR5K3BBL";

test("amounts convert exactly, and never round", () => {
  assert.equal(toUnits("12.50"), 125_000_000n);
  assert.equal(toUnits("0.0000001"), 1n);
  for (const bad of ["", "-1", "1.", "1,5", "1e3", "0.00000001", "abc"]) assert.throws(() => toUnits(bad), /Not an amount/);
  assert.equal(fromUnits(125_000_000n), "12.5");
  assert.equal(fromUnits(1n), "0.0000001");
  assert.equal(fromUnits(0n), "0");
  assert.equal(fromUnits(-5_000_000n), "-0.5");
});

test("the amount to send from another chain always covers Circle's fee", () => {
  assert.equal(amountToSend(toUnits("0.25")), "0.26");
  assert.equal(amountToSend(toUnits("25")), "25.01");
  assert.equal(amountToSend(toUnits("100")), "100.03");
  for (const due of [1n, 99_999n, 2_500_000n, 12_345_678n, 10n ** 12n]) {
    const sent = toUnits(amountToSend(due));
    assert.ok(sent - (sent * 14n) / 100_000n >= due, String(due)); // the fee seen on mainnet and testnet is 0.013%
  }
});

test("the W address is the one really paid on mainnet", () => {
  // docs/EVIDENCE.md, "Real USDC to a W address": this address was credited to invoice 2.
  assert.equal(wAddress(MAINNET, 2), "WDQDZ4RISU3XMMEXQGJPZKHQI2WPDEA7IYJQLWDBX2KNF54OWR5K2AAAAAAAAAAAAIKXE");
  assert.throws(() => wAddress(MAINNET.replace("Z4R", "Z5R"), 2), /Mistyped/);
  assert.throws(() => wAddress(MAINNET, 0), /Not an invoice number/);
});

test("the words stay after #, and their hash is the reference", async () => {
  const words = { from: "Kiln & Clay ", what: "Order 7: mug" };
  const u = new URL(payLink(MAINNET, 7, { words }));
  assert.equal(u.searchParams.get("m"), MAINNET);
  assert.ok(!u.search.includes("mug"));
  assert.equal(new URLSearchParams(u.hash.slice(1)).get("from"), "Kiln & Clay");
  assert.equal((await referenceFor(words)).length, 32);
  assert.deepEqual(await referenceFor(words), await referenceFor({ from: "Kiln & Clay", what: " Order 7: mug" }));
  // The same words twice give two references, and the link carries what is needed to check them.
  const [a, b] = [privateWords(words), privateWords(words)];
  assert.notDeepEqual(await referenceFor(a), await referenceFor(b));
  const h = new URLSearchParams(new URL(payLink(MAINNET, 7, { words: a })).hash.slice(1));
  assert.deepEqual(await referenceFor({ from: h.get("from"), what: h.get("for"), key: h.get("k") }), await referenceFor(a));
});

const raw = (topic, value) => ({ id: "0001-01", contract: MAINNET, tx: "ab", at: "2026-12-24T00:00:00Z", topic, value });

test("contract events become invoice events", () => {
  const paid = invoiceEvent("testnet", raw(["payment_credited", 8n], { source: ["Direct"], status: ["Paid"], amount: 5n, applied: 5n, surplus: 0n }));
  assert.equal(paid.type, "invoice.paid");
  assert.deepEqual(paid.data, { network: "testnet", contract: MAINNET, invoice: "8", amount: "5", applied: "5", surplus: "0", via: "direct", tx: "ab" });
  const back = invoiceEvent("testnet", raw(["surplus_refunded", 8n], { amount: 1n, domain: 6 }));
  assert.equal(back.type, "invoice.refunded");
  assert.equal(back.data.toDomain, 6);
  assert.equal(invoiceEvent("testnet", raw(["withdrawn"], {})), null);
});

test("signatures: tampering, another secret and old messages are refused", () => {
  const body = '{"id":"1"}';
  const sig = signWebhook("s3cret", body);
  assert.ok(verifyWebhook(body, sig, "s3cret"));
  assert.ok(!verifyWebhook(body.replace("1", "2"), sig, "s3cret"));
  assert.ok(!verifyWebhook(body, sig, "other"));
  assert.ok(!verifyWebhook(body, undefined, "s3cret"));
  assert.ok(!verifyWebhook(body, signWebhook("s3cret", body, Math.floor(Date.now() / 1000) - 600), "s3cret"));
  assert.throws(() => verifyWebhook(body, sig, ""), /secret/);
});

test("a refused delivery is retried with the same id", async () => {
  const got = [];
  const server = createServer((req, res) => {
    let body = "";
    req.on("data", (d) => (body += d));
    req.on("end", () => {
      got.push({ id: req.headers["landfall-event-id"], ok: verifyWebhook(body, String(req.headers["landfall-signature"]), "s"), body });
      res.writeHead(got.length === 1 ? 500 : 200).end();
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const event = invoiceEvent("testnet", raw(["payment_credited", 1n], { source: ["Cctp"], status: ["Overpaid"], amount: 6n, applied: 5n, surplus: 1n }));
  await deliver(`http://127.0.0.1:${server.address().port}/hook`, "s", event);
  server.close();
  server.closeAllConnections();
  assert.equal(got.length, 2);
  assert.deepEqual([got[0].id, got[0].ok, got[1].id, got[1].ok], ["0001-01", true, "0001-01", true]);
  assert.equal(got[0].body, got[1].body);
  await assert.rejects(deliver("http://127.0.0.1:1/", "", event), /secret/);
});
