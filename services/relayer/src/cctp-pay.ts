/**
 * Pay a Landfall invoice from Base Sepolia with CCTP v2 depositForBurnWithHook.
 * Usage: npm run pay:cctp -- <invoiceId> <amountUSDC> [--refund] [--standard]
 */
import { erc20Abi, parseAbi, parseUnits, type Hex } from "viem";
import { TESTNET } from "./config.js";
import { baseClients, evmToBytes32, landfallHook, strkeyToBytes32 } from "./lib.js";

const TOKEN_MESSENGER_ABI = parseAbi([
  "function depositForBurnWithHook(uint256 amount, uint32 destinationDomain, bytes32 mintRecipient, address burnToken, bytes32 destinationCaller, uint256 maxFee, uint32 minFinalityThreshold, bytes hookData)",
]);

const [idArg, amtArg, ...flags] = process.argv.slice(2);
if (!idArg || !amtArg) {
  console.error("usage: pay:cctp <invoiceId> <amountUSDC> [--refund] [--standard]");
  process.exit(1);
}
const invoiceId = BigInt(idArg);
/** The amount the invoice should RECEIVE. The burn is grossed up so Circle's fee doesn't leave it short. */
const net = parseUnits(amtArg, 6);
const fast = !flags.includes("--standard");

const { account, pub, wallet } = baseClients();
const usdc = TESTNET.base.usdc as Hex;
const messenger = TESTNET.base.tokenMessenger as Hex;
const landfall = strkeyToBytes32(TESTNET.stellar.landfall);
const hook = landfallHook(
  invoiceId,
  flags.includes("--refund") ? { domain: TESTNET.base.domain, to: evmToBytes32(account.address) } : undefined,
);

// Fast transfer fee from IRIS (basis points), with headroom.
const fees = (await (await fetch(`${TESTNET.iris}/v2/burn/USDC/fees/${TESTNET.base.domain}/${TESTNET.stellar.domain}`)).json()) as {
  finalityThreshold: number;
  minimumFee: number;
}[];
const bps = fees.find((f) => f.finalityThreshold === (fast ? 1000 : 2000))?.minimumFee ?? 0;
// fee = amount × bps / 10 000, so send amount = ceil(net × 10 000 / (10 000 − bps)). Work in 1/100 bps.
const bpsX100 = BigInt(Math.ceil(bps * 100));
const amount = flags.includes("--no-gross") ? net : (net * 1_000_000n + (1_000_000n - bpsX100) - 1n) / (1_000_000n - bpsX100);
const maxFee = fast ? amount - net + 1n : 0n;

const bal = await pub.readContract({ address: usdc, abi: erc20Abi, functionName: "balanceOf", args: [account.address] });
console.log(`From ${account.address} · USDC ${Number(bal) / 1e6} · invoice #${invoiceId} receives ${amtArg} · burning ${Number(amount) / 1e6}`);
console.log(`  mode ${fast ? "fast (1000)" : "standard (2000)"} · fee ${bps} bps · maxFee ${maxFee} units`);
console.log(`  mintRecipient = destinationCaller = ${landfall}`);
console.log(`  hookData ${hook}`);
if (bal < amount) throw new Error("Not enough Base Sepolia USDC. Get some at faucet.circle.com.");

const allowance = await pub.readContract({
  address: usdc,
  abi: erc20Abi,
  functionName: "allowance",
  args: [account.address, messenger],
});
if (allowance < amount) {
  const h = await wallet.writeContract({ address: usdc, abi: erc20Abi, functionName: "approve", args: [messenger, amount] });
  await pub.waitForTransactionReceipt({ hash: h });
  console.log(`  approve ${TESTNET.base.explorer}/tx/${h}`);
}

const hash = await wallet.writeContract({
  address: messenger,
  abi: TOKEN_MESSENGER_ABI,
  functionName: "depositForBurnWithHook",
  args: [amount, TESTNET.stellar.domain, landfall, usdc, landfall, maxFee, fast ? 1000 : 2000, hook],
});
const rc = await pub.waitForTransactionReceipt({ hash });
console.log(`Burn ${rc.status}: ${TESTNET.base.explorer}/tx/${hash}`);
console.log(`Next: npm run settle -- ${hash}`);
