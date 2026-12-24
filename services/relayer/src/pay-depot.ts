/**
 * Pay an invoice the way a customer does: one plain USDC transfer to its deposit address.
 * Testnet only. The sender is also the refund address, so an overpayment can go back to it.
 * Usage: LANDFALL_EVM=arbitrum-sepolia npm run pay:depot -- <invoiceId> <usdcAmount>
 */
import { erc20Abi, parseUnits, type Hex } from "viem";
import { EVM, NET } from "./config.js";
import { DEPOT_FACTORY, FACTORY_ABI, depotAddress } from "./depot.js";
import { baseClients } from "./lib.js";

if (NET.name !== "testnet") throw new Error("pay:depot spends the test wallet, so it only runs on testnet.");
if (!DEPOT_FACTORY) throw new Error("DepotFactory not deployed yet (set DEPOT_FACTORY).");
const [idArg, amountArg] = process.argv.slice(2);
if (!idArg || !amountArg) {
  console.error("usage: pay:depot <invoiceId> <usdcAmount>");
  process.exit(1);
}
const id = BigInt(idArg);
const amount = parseUnits(amountArg, 6);
const { account, pub, wallet } = baseClients();
const depot = depotAddress(DEPOT_FACTORY, id, account.address);
const onchain = await pub.readContract({ address: DEPOT_FACTORY, abi: FACTORY_ABI, functionName: "depotAddress", args: [id, account.address] });
if (onchain.toLowerCase() !== depot.toLowerCase()) throw new Error(`address mismatch: factory says ${onchain}`);

const hash = await wallet.writeContract({ address: EVM.usdc as Hex, abi: erc20Abi, functionName: "transfer", args: [depot, amount] });
const rc = await pub.waitForTransactionReceipt({ hash });
console.log(`${EVM.name}: sent ${amountArg} USDC to ${depot} for invoice #${id} (${rc.status}): ${EVM.explorer}/tx/${hash}`);
if (rc.status !== "success") process.exit(1);
