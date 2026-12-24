/**
 * Two assistants do business, on the real test networks. Each is a separate Landfall server with its own key, driven by the
 * same calls an AI model would make (the script chooses them, so there is no model and no API key here):
 * a studio invoices a customer on Base and is paid → a supplier invoices the studio → the studio pays it with x402.
 *
 *   npm run demo:agents        (from the repository's root)
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const folder = mkdtempSync(join(tmpdir(), "landfall-agents-"));
const started = Date.now();
/** @param {string} who */
async function assistant(who) {
  const client = new Client({ name: who, version: "1" });
  const env = { ...process.env, LANDFALL_AGENT_FILE: join(folder, `${who}.json`), LANDFALL_DAILY_LIMIT: "0.50" };
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [fileURLToPath(new URL("server.js", import.meta.url))], env }));
  /** @param {string} name @param {object} [args] */
  const call = async (name, args = {}, show = (/** @type {any} */ _) => true) => {
    const r = await client.callTool({ name, arguments: args }, undefined, { timeout: 120_000 });
    const text = r.content[0].text;
    if (r.isError) throw new Error(text);
    const result = JSON.parse(text);
    if (!show(result)) return result;
    console.log(`\n${Math.round((Date.now() - started) / 1000)} s  ${who} → ${name}(${JSON.stringify(args)})`);
    for (const [k, v] of Object.entries(result)) console.log(`       ${k}: ${typeof v === "object" ? JSON.stringify(v) : v}`);
    return result;
  };
  return { call, close: () => client.close() };
}
const refused = async (/** @type {Promise<unknown>} */ call, /** @type {RegExp} */ why) => {
  const e = await call.then(() => null, (x) => x);
  if (!e || !why.test(e.message)) throw new Error(`Expected a refusal, got ${e ? e.message : "a payment"}`);
  console.log(`\n${Math.round((Date.now() - started) / 1000)} s  Refused, as it should be: ${e.message}`);
};

const open = [];
try {
  const studio = await assistant("studio");
  open.push(studio);
  const supplier = await assistant("supplier");
  open.push(supplier);

  await studio.call("open_business", { name: "Studio" });
  await supplier.call("open_business", { name: "Supplier" });

  const job = await studio.call("create_invoice", { amount: "0.30", what: "Logo design" });
  await studio.call("demo_customer_pays", { invoice: job.invoice });
  let paid;
  for (let i = 0; i < 30 && !paid?.paidInFull; i++) {
    if (i) await new Promise((r) => setTimeout(r, 2000));
    paid = await studio.call("check_invoice", { invoice: job.invoice }, (r) => r.paidInFull);
  }
  if (!paid?.paidInFull) throw new Error("The payment from Base is taking longer than usual. It is safe; run the demo again later.");
  await studio.call("withdraw", { amount: "0.30" });

  const bill = await supplier.call("create_invoice", { amount: "0.20", what: "Font licence" });
  await refused(studio.call("pay_invoice", { link: bill.linkForPeople, maxAmount: "0.10" }), /more than the 0\.1 you allowed/);
  await studio.call("pay_invoice", { link: bill.linkForPeople, maxAmount: "0.20" });
  await studio.call("pay_invoice", { link: bill.linkForPeople, maxAmount: "0.20" }); // asking twice pays once
  const end = await supplier.call("check_invoice", { invoice: bill.invoice });
  if (end.status !== "Paid" || end.received !== "0.2") throw new Error("The supplier's invoice should be exactly paid.");
  const big = await supplier.call("create_invoice", { amount: "0.40", what: "More fonts" });
  await refused(studio.call("pay_invoice", { link: big.linkForAssistants, maxAmount: "1" }), /daily limit/);
  console.log(`\nDone in ${Math.round((Date.now() - started) / 1000)} seconds.`);
} catch (e) {
  console.error(`\nThe demo stopped: ${e instanceof Error ? e.message.split("\n")[0] : e}`);
  process.exitCode = 1;
} finally {
  await Promise.all(open.map((a) => a.close()));
  rmSync(folder, { recursive: true, force: true });
}
