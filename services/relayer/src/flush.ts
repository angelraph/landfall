/**
 * Flush a Landfall deposit address on Base Sepolia (anyone can).
 * Usage: npm run flush -- <invoiceId> [refundTo] [--standard]
 *        npm run flush -- address <invoiceId> [refundTo]     (just print the deposit address)
 */
import { erc20Abi, type Hex } from "viem";
import { TESTNET } from "./config.js";
import { DEPOT_FACTORY, FACTORY_ABI, ZERO, depotAddress } from "./depot.js";
import { baseClients } from "./lib.js";

const args = process.argv.slice(2);
if (!DEPOT_FACTORY) throw new Error("DepotFactory not deployed yet (set DEPOT_FACTORY).");
const onlyAddress = args[0] === "address";
const rest = onlyAddress ? args.slice(1) : args;
const id = BigInt(rest[0] ?? "0");
const refundTo = (rest[1] && rest[1].startsWith("0x") ? rest[1] : ZERO) as Hex;
const depot = depotAddress(DEPOT_FACTORY, id, refundTo);
console.log(`Invoice #${id} · refund ${refundTo === ZERO ? "Stellar only" : refundTo} · deposit address ${depot}`);
if (onlyAddress) process.exit(0);

const { pub, wallet } = baseClients();
const onchain = await pub.readContract({ address: DEPOT_FACTORY, abi: FACTORY_ABI, functionName: "depotAddress", args: [id, refundTo] });
if (onchain.toLowerCase() !== depot.toLowerCase()) throw new Error(`address mismatch: factory says ${onchain}`);
const bal = await pub.readContract({ address: TESTNET.base.usdc as Hex, abi: erc20Abi, functionName: "balanceOf", args: [depot] });
if (bal === 0n) {
  console.log("Nothing to flush.");
  process.exit(0);
}
const fast = !args.includes("--standard");
const fees = (await (await fetch(`${TESTNET.iris}/v2/burn/USDC/fees/${TESTNET.base.domain}/${TESTNET.stellar.domain}`)).json()) as {
  finalityThreshold: number;
  minimumFee: number;
}[];
const bps = fees.find((f) => f.finalityThreshold === 1000)?.minimumFee ?? 0;
const capX100 = await pub.readContract({ address: DEPOT_FACTORY, abi: FACTORY_ABI, functionName: "maxFeeBpsX100" });
const want = (bal * BigInt(Math.ceil(bps * 100))) / 1_000_000n + 1n;
const cap = (bal * capX100) / 1_000_000n;
const maxFee = fast ? (want < cap ? want : cap) : 0n;
const hash = await wallet.writeContract({
  address: DEPOT_FACTORY,
  abi: FACTORY_ABI,
  functionName: "flush",
  args: [id, refundTo, maxFee, fast ? 1000 : 2000],
});
const rc = await pub.waitForTransactionReceipt({ hash });
console.log(`Flushed ${Number(bal) / 1e6} USDC (${rc.status}): ${TESTNET.base.explorer}/tx/${hash}`);
