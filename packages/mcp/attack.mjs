/**
 * Tries to cheat the live x402 endpoint, on the test network: pay too little, pay someone else, use one payment for two
 * invoices, use it twice, pay twice at once. Needs a test account that holds USDC: LANDFALL_AGENT_FILE=<file> node attack.mjs
 */
import { x402Client, x402HTTPClient } from "@x402/core/client";
import { createEd25519Signer } from "@x402/stellar";
import { ExactStellarScheme } from "@x402/stellar/exact/client";
import { fromUnits, toUnits, x402Link } from "@landfall/sdk";
import { createInvoice, createTestOwner, getBalances, getInvoice, openBusiness, usdcBalance } from "@landfall/sdk/stellar";
import { wallet } from "./wallet.js";

const { key } = await wallet();
const http = new x402HTTPClient(new x402Client().register("stellar:testnet", new ExactStellarScheme(createEd25519Signer(key.secret(), "stellar:testnet"))));
const owner = await createTestOwner();
const { contract } = await openBusiness(owner);
const invoice = async () => (await createInvoice(owner, contract, { amount: toUnits("0.01"), words: { from: "Attack test", what: "Test" } })).id;
const ids = [await invoice(), await invoice(), await invoice()];

/** Sign a payment for invoice `id`, after `change` has tampered with what it asks for. */
async function sign(id, change = (o) => o) {
  const r = await fetch(x402Link(contract, id));
  const ask = http.getPaymentRequiredResponse((h) => r.headers.get(h), await r.json());
  return http.encodePaymentSignatureHeader(await http.createPaymentPayload({ ...ask, accepts: [change({ ...ask.accepts[0] })] }));
}
const send = async (id, headers) => {
  const r = await fetch(x402Link(contract, id), { headers });
  return { ...(await r.json()), status: r.status };
};
let bad = 0;
const expect = (what, ok, seen) => {
  if (!ok) bad++;
  console.log(`${ok ? "ok  " : "FAIL"}  ${what}  (${seen})`);
};

const before = await usdcBalance(key.publicKey());
let r = await send(ids[0], await sign(ids[0], (o) => ({ ...o, amount: "1" })));
expect("too little is refused", r.status === 402, `${r.status} ${r.error}`);
r = await send(ids[0], await sign(ids[0], (o) => ({ ...o, payTo: "CCUW74VFMZNN52XYMT6GFK24S5FATTFRKSRM2M4FUK5YWZUJRTPYM4SO" })));
expect("a payment to someone else is refused", r.status >= 400, `${r.status} ${r.error}`);
r = await send(ids[0], { "PAYMENT-SIGNATURE": "not a payment" });
expect("nonsense is refused", r.status === 400, `${r.status} ${r.error}`);
expect("no money has moved", (await usdcBalance(key.publicKey())) === before, fromUnits(before));

const good = await sign(ids[0]);
r = await send(ids[0], good);
expect("a real payment is taken", r.status === 200 && !!r.tx, r.tx);
r = await send(ids[1], good);
expect("the same payment can't pay a second invoice", r.status !== 200, `${r.status} ${r.error}`);
r = await send(ids[0], good);
expect("sending it again pays nothing more", r.status === 200 && !r.tx, `${r.status}, no transaction`);

const [a, b] = await Promise.all([sign(ids[2]), sign(ids[2])]);
const both = await Promise.all([send(ids[2], a), send(ids[2], a), send(ids[2], b)]);
const third = await getInvoice(contract, ids[2]);
expect("two payments at once: only one is taken", third.settled && third.received === third.amount, `${both.map((x) => x.status)}; received ${fromUnits(third.received)}, extra ${fromUnits(third.surplus)}`);
const spent = before - (await usdcBalance(key.publicKey()));
const held = await getBalances(contract);
expect("every cent is accounted for", held.unassigned === 0n && spent === held.available + held.held, `spent ${fromUnits(spent)}, credited ${fromUnits(held.available + held.held)}`);
expect("the other invoice is untouched", (await getInvoice(contract, ids[1])).received === 0n, "0 received");
console.log(bad ? `${bad} failed` : `All held. ${contract}`);
process.exitCode = bad ? 1 : 0;
