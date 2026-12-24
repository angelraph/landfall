/**
 * Kiln & Clay: a small shop that takes USDC from any chain with Landfall. Testnet, no keys needed.
 *
 *   npm install && npm start      then open http://localhost:4100
 *
 * The first start opens the shop's own Landfall business. After that:
 *   Buy → an invoice on Stellar → the customer sends USDC to its address → the contract records it →
 *   a signed notification → the shop checks the invoice on-chain itself → the order is paid.
 */
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { Keypair } from "@stellar/stellar-sdk";
import { amountToSend, demoCustomerPays, fromUnits, payOptions, privateWords, referenceFor, settle, toUnits } from "@landfall/sdk";
import { createInvoice, createTestOwner, getInvoice, openBusiness, watch } from "@landfall/sdk/stellar";
import { deliver, verifyWebhook } from "@landfall/sdk/webhooks";
import { homePage, orderPage } from "./pages.js";

const PORT = Number(process.env.PORT ?? 4100);
const FILE = new URL(".shop.json", import.meta.url);
const PRODUCTS = [
  { id: "mug", name: "Speckled mug", price: "0.25", colour: "#c98a63" },
  { id: "bowl", name: "Rice bowl", price: "0.35", colour: "#7d9a8c" },
  { id: "vase", name: "Bud vase", price: "0.45", colour: "#5d6f94" },
];

// ---------- the shop's own records ----------

/** @type {{ ownerSecret: string, contract: string, webhookSecret: string, cursor: string | null, orders: Record<string, any>, seen: string[] }} */
let shop;
const save = () => writeFileSync(FILE, JSON.stringify(shop, null, 2), { mode: 0o600 });
if (existsSync(FILE)) shop = JSON.parse(readFileSync(FILE, "utf8"));
else {
  console.log("Opening the shop's Landfall business on Stellar's testnet…");
  const owner = await createTestOwner();
  const { contract, tx } = await openBusiness(owner);
  shop = { ownerSecret: owner.secret(), contract, webhookSecret: randomBytes(32).toString("hex"), cursor: null, orders: {}, seen: [] };
  save();
  console.log(`  ${contract}\n  https://stellar.expert/explorer/testnet/tx/${tx}`);
}
const owner = Keypair.fromSecret(shop.ownerSecret);

// ---------- buying ----------

async function buy(product) {
  const id = randomUUID().slice(0, 8);
  const words = privateWords({ from: "Kiln & Clay", what: `Order ${id}: ${product.name}` });
  const { id: invoice, tx } = await createInvoice(owner, shop.contract, { amount: toUnits(product.price), words });
  const pay = await payOptions(shop.contract, invoice, { words });
  const toSend = amountToSend(toUnits(product.price));
  shop.orders[id] = { id, product, words, invoice, invoiceTx: tx, pay, toSend, refundTo: null, status: "waiting", events: [] };
  save();
  console.log(`Order ${id}: ${product.name}, ${product.price} USDC → invoice ${invoice}`);
  return id;
}

// ---------- being told about payments ----------

/** Landfall's notification. Anyone can post here, so the signature comes first and the chain has the last word. */
async function onNotification(rawBody, headers) {
  if (!verifyWebhook(rawBody, headers["landfall-signature"], shop.webhookSecret)) return 401;
  const event = JSON.parse(rawBody);
  if (shop.seen.includes(event.id)) return 200; // a repeat
  const order = Object.values(shop.orders).find((o) => String(o.invoice) === event.data.invoice);
  if (event.data.contract === shop.contract && order) {
    const invoice = await getInvoice(shop.contract, order.invoice);
    const expected = Buffer.from(await referenceFor(order.words)).toString("hex");
    order.events.push({ type: event.type, tx: event.data.tx, at: event.created });
    if (invoice.settled && invoice.amount === toUnits(order.product.price) && invoice.reference === expected && order.status !== "paid") {
      order.status = "paid";
      console.log(`Order ${order.id}: paid. Ship it. (${event.type}, checked on-chain)`);
    }
    order.extra = invoice.surplus > 0n ? fromUnits(invoice.surplus) : null;
  }
  shop.seen = [...shop.seen, event.id].slice(-500);
  save();
  return 200;
}

// Reads the contract's events and posts each to the shop, signed. In production run this in its own process (the relayer
// in services/relayer does the same job), so a notification waits while the shop restarts.
watch(shop.contract, (event) => deliver(`http://127.0.0.1:${PORT}/landfall`, shop.webhookSecret, event), {
  cursor: shop.cursor,
  onCursor: (cursor) => {
    shop.cursor = cursor;
    save();
  },
  onProblem: (e) => console.log(`  will look again: ${e instanceof Error ? e.message.split("\n")[0] : e}`),
});

/** While someone is looking at an unpaid order, ask the hosted service to hurry it along. One request at a time. */
const busy = new Set();
function hurry(order) {
  if (order.status === "paid" || busy.has(order.id)) return;
  busy.add(order.id);
  settle(shop.contract, order.invoice, order.refundTo ?? undefined)
    .then((p) => (order.stage = p.moves[0]?.stage ?? order.stage))
    .catch(() => {})
    .finally(() => busy.delete(order.id));
}

// ---------- web server ----------

const server = createServer(async (req, res) => {
  const path = new URL(req.url ?? "/", "http://shop").pathname;
  const send = (code, type, body) => res.writeHead(code, { "content-type": type, "cache-control": "no-store" }).end(body);
  const html = (body, code = 200) => send(code, "text/html; charset=utf-8", body);
  try {
    let body = "";
    for await (const chunk of req.setEncoding("utf8")) if ((body += chunk).length > 20_000) return void send(413, "text/plain", "Too large");

    if (req.method === "POST" && path === "/landfall") return void res.writeHead(await onNotification(body, req.headers)).end();

    const product = req.method === "POST" && PRODUCTS.find((p) => path === `/buy/${p.id}`);
    if (product) return void res.writeHead(303, { location: `/order/${await buy(product)}` }).end();

    const [, id, action] = /^\/order\/([0-9a-f]{8})(?:\/(status|demo))?$/.exec(path) ?? [];
    const order = id && shop.orders[id];
    if (order && action === "demo" && req.method === "POST") {
      const p = await demoCustomerPays(shop.contract, order.invoice);
      Object.assign(order, { refundTo: p.from, demo: p, stage: "sent" });
      save();
      return void res.writeHead(303, { location: `/order/${id}` }).end();
    }
    if (order && action === "status") {
      hurry(order);
      return void send(200, "application/json", JSON.stringify({ status: order.status, stage: order.stage ?? null }));
    }
    if (order && !action) return void html(orderPage(order, shop.contract));
    if (path === "/") return void html(homePage(PRODUCTS, Object.values(shop.orders).reverse()));
    html("<p>Not found. <a href='/'>Back to the shop</a></p>", 404);
  } catch (e) {
    const why = e instanceof Error ? e.message.split("\n")[0] : String(e);
    console.log(`  ${req.method} ${path}: ${why}`);
    if (!res.headersSent) html(`<p>That didn't work: ${why.replace(/[<>&]/g, "")}</p><p><a href="${path.replace(/\/(demo|status)$/, "").replace(/^\/buy.*/, "/").replace(/[^\w/]/g, "")}">Go back</a></p>`, 502);
  }
});
server.listen(PORT, "127.0.0.1", () => console.log(`Kiln & Clay is open at http://localhost:${PORT}`));
