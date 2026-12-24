/**
 * The whole journey in one command, on the real test networks. No keys, no wallet, nothing simulated:
 * open a business → invoice → a customer pays from Base → credited on Stellar → extra sent back to Base → money withdrawn.
 *
 *   npm run demo        (from the repository's root, or from this folder)
 */
import { demoCustomerPays, fromUnits, payLink, privateWords, settle, toUnits } from "@landfall/sdk";
import { acceptUsdc, createInvoice, createTestOwner, getInvoice, openBusiness, refund, withdraw } from "@landfall/sdk/stellar";

const stellar = (tx) => `https://stellar.expert/explorer/testnet/tx/${tx}`;
const started = Date.now();
let n = 0;
/** @param {string} what @param {string[]} links */
const step = (what, ...links) => console.log(`\n${++n}. ${what}  (${Math.round((Date.now() - started) / 1000)} s)${links.map((l) => `\n   ${l}`).join("")}`);
const check = (ok, what) => {
  if (!ok) throw new Error(`Expected ${what}`);
};
/** Ask the hosted service to move things along until `done`, for up to three minutes. */
async function until(contract, id, payer, what, done) {
  for (let i = 0; i < 60; i++) {
    const p = await settle(contract, id, payer).catch((e) => void console.log(`   (${e.message} Trying again.)`));
    if (p && done(p)) return p;
    await new Promise((r) => setTimeout(r, 3000));
  }
  throw new Error(`${what} is taking longer than three minutes. The payment is safe; run the demo again later.`);
}

try {
  console.log("Landfall on Stellar testnet and Base Sepolia. Every link below is a real transaction.");
  const owner = await createTestOwner();
  const { contract, tx: opened } = await openBusiness(owner);
  step(`A business opens its own contract: ${contract}`, stellar(opened));

  const words = privateWords({ from: "Demo Studio", what: "Website design" });
  const amount = toUnits("0.25");
  const { id, tx: created } = await createInvoice(owner, contract, { amount, words });
  step(`It writes invoice ${id} for 0.25 USDC`, stellar(created), payLink(contract, id, { words }));

  const pay = await demoCustomerPays(contract, id);
  step(`A customer sends ${pay.amount} USDC on Base, by plain transfer, to ${pay.depositAddress}`, pay.url);

  const paid = await until(contract, id, pay.from, "The payment", (p) => p.status === "Paid" || p.status === "Overpaid");
  const invoice = await getInvoice(contract, id);
  check(invoice.settled && invoice.surplus > 0n, "the invoice to be paid, with some extra");
  const move = paid.moves[0];
  step(`Stellar records it: invoice ${id} is paid, and ${fromUnits(invoice.surplus)} USDC extra is held apart`, move.moveUrl, ...(move.paidTx ? [stellar(move.paidTx)] : []));

  const back = await refund(owner, contract, id);
  step(`The business sends the extra back: ${fromUnits(back.amount)} USDC`, stellar(back.tx));
  const returned = await until(contract, id, pay.from, "The refund", (p) => p.refunds.some((r) => r.stage === "returned"));
  step("It arrives on Base, at the address that paid", ...returned.refunds.flatMap((r) => r.arrivedUrl ?? []));

  await acceptUsdc(owner);
  const out = await withdraw(owner, contract, { to: owner.publicKey(), amount });
  step("The business withdraws its 0.25 USDC. Only its own key can do this", stellar(out.tx));

  const end = await getInvoice(contract, id);
  check(end.status === "Paid" && end.surplus === 0n && end.refunded === back.amount, "the invoice to end exactly paid");
  console.log(`\nDone in ${Math.round((Date.now() - started) / 1000)} seconds. The same journey with real USDC on mainnet is in docs/EVIDENCE.md.`);
} catch (e) {
  console.error(`\nThe demo stopped: ${e instanceof Error ? e.message.split("\n")[0] : e}`);
  process.exitCode = 1;
}
