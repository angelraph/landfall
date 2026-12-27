import { after } from "next/server";
import { erc20Abi, formatUnits, parseAbiItem, type Hex } from "viem";
import { HOUR, TESTNET, hostedEvm, reader, recentLogs } from "@/lib/server/chains";
import { fail, invoiceRequest } from "@/lib/server/request";
import { depositAddress, readInvoice, seeThrough, sendRetrying, windowFor } from "@/lib/server/settle";

export const maxDuration = 180;

/** The largest invoice the demo customer pays, and what it adds on top so a refund can be shown (1.00 and 0.05 USDC). */
const MAX_DUE = 1_000_000n;
const EXTRA = 50_000n;
/** Demo payments per hour, for everyone together. Counted on-chain, so it holds across servers and restarts. */
const HOURLY_LIMIT = 40;

const TRANSFER = parseAbiItem("event Transfer(address indexed from, address indexed to, uint256 value)");

/**
 * POST { account, id }: the demo customer pays a trial invoice with real test USDC on Base Sepolia, as a plain
 * transfer to the invoice's deposit address. The refund address is the customer's own, so extra money can go back.
 */
export async function POST(req: Request) {
  const r = await invoiceRequest(req);
  if (r instanceof Response) return r;
  if (r.service !== TESTNET) return fail(400, "The demo customer only pays in test mode.");
  const c = TESTNET.chains[0];
  try {
    const inv = await readInvoice(TESTNET, r.account, r.id);
    if (inv.status !== "Open") return fail(409, "This invoice already has a payment.");
    const due = (inv.amount + 9n) / 10n; // 7 decimals on Stellar, 6 on Base
    if (due > MAX_DUE) return fail(400, "The demo customer pays invoices of up to 1.00 test dollars.");
    const value = due + EXTRA;

    const { account: customer, wallet } = hostedEvm(TESTNET, c);
    const pub = reader(c);
    const to = await depositAddress(TESTNET, c, r.account, r.id, customer.address);
    const payments = (seconds: number, args: { from: Hex; to?: Hex }) => recentLogs(c, seconds, (range) => pub.getLogs({ address: c.usdc, event: TRANSFER, args, ...range }));
    const [balance, sent, toThis] = await Promise.all([
      pub.readContract({ address: c.usdc, abi: erc20Abi, functionName: "balanceOf", args: [customer.address] }),
      payments(HOUR, { from: customer.address }),
      payments(windowFor(inv), { from: customer.address, to }),
    ]);
    if (toThis.length) return fail(409, "The demo customer has already paid this invoice.");
    if (sent.length >= HOURLY_LIMIT) return fail(429, "Many people are trying this right now. Please come back in a few minutes.");
    if (balance < value) return fail(503, "The demo customer has run out of test dollars. You can still pay this invoice yourself with test USDC.");

    const tx: Hex = await sendRetrying(() => wallet.writeContract({ address: c.usdc, abi: erc20Abi, functionName: "transfer", args: [to, value] }));
    after(() => seeThrough(TESTNET, r.account, r.id, customer.address, 100));
    await pub.waitForTransactionReceipt({ hash: tx, timeout: 30_000 });
    return Response.json({ chain: c.name, amount: formatUnits(value, 6), from: customer.address, depositAddress: to, tx, url: `${c.explorer}/tx/${tx}` });
  } catch (e) {
    const why = e instanceof Error ? e.message : String(e);
    if (/Contract, #1\)/.test(why)) return fail(404, "No such invoice.");
    console.error("try-pay", why.split("\n")[0]);
    return fail(503, "The test network did not answer. Try again in a moment.");
  }
}
