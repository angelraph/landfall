/**
 * Webhooks end to end against a local server: signature, retry, stable event id, tamper and age checks.
 * verifyWebhook below is the same code the site's /integrate page tells merchants to use.
 * Run: npm test
 */
import assert from "node:assert/strict";
import { createHmac, timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { test } from "node:test";

function verifyWebhook(rawBody: string, header: string, secret: string): boolean {
  const m = /^t=(\d+),v1=([0-9a-f]{64})$/.exec(header);
  if (!m || Math.abs(Date.now() / 1000 - Number(m[1])) > 300) return false;
  const expected = createHmac("sha256", secret).update(`${m[1]}.${rawBody}`).digest();
  return timingSafeEqual(expected, Buffer.from(m[2], "hex"));
}

test("delivers a signed event, retries a failure with the same id", async () => {
  const got: { id: string; sig: string; body: string }[] = [];
  let done!: () => void;
  const twice = new Promise<void>((r) => (done = r));
  const server = createServer((req, res) => {
    let body = "";
    req.on("data", (d) => (body += d));
    req.on("end", () => {
      got.push({ id: String(req.headers["landfall-event-id"]), sig: String(req.headers["landfall-signature"]), body });
      res.statusCode = got.length === 1 ? 500 : 200; // first try fails
      res.end();
      if (got.length === 2) done();
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  process.env.WEBHOOK_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}/hook`;
  process.env.WEBHOOK_SECRET = "test-secret";
  const { notify } = await import("./webhooks.js");
  await notify({ network: "testnet", invoice: "8", status: "Paid", received: "10000000", applied: "10000000", surplus: "0", refunded: "0", via: "w-address", stellarTx: "ab" });
  await twice;
  server.close();
  server.closeAllConnections();

  assert.equal(got[0].id, got[1].id);
  const event = JSON.parse(got[1].body);
  assert.equal(event.type, "invoice.paid");
  assert.equal(event.id, got[1].id);
  assert.equal(event.data.invoice, "8");
  assert.ok(verifyWebhook(got[1].body, got[1].sig, "test-secret"));
  assert.ok(!verifyWebhook(got[1].body.replace("Paid", "Open"), got[1].sig, "test-secret"), "tampered body");
  assert.ok(!verifyWebhook(got[1].body, got[1].sig, "wrong"), "wrong secret");
  const old = Math.floor(Date.now() / 1000) - 600;
  const stale = createHmac("sha256", "test-secret").update(`${old}.${got[1].body}`).digest("hex");
  assert.ok(!verifyWebhook(got[1].body, `t=${old},v1=${stale}`, "test-secret"), "stale signature");
});
