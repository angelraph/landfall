/**
 * One-command Landfall demo on Stellar testnet + Base Sepolia. Every step is a real transaction.
 *
 *   1. Owner issues a 1.50 USDC invoice on Stellar.
 *   2. A Stellar payer sends 0.50 USDC to the invoice's W address (no memo); the relayer attributes it → Partial.
 *   3. A Base Sepolia payer burns 1.20 USDC through CCTP with a refund route; the relayer settles it → Overpaid.
 *   4. The operator refunds the ~0.20 surplus to the payer on Base; it is minted back on Base → Paid.
 *
 * Usage: npm run demo   (needs the stellar-cli identities and a funded Base Sepolia test key, see README)
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { erc20Abi, parseAbi, parseUnits, type Hex } from "viem";
import { NET, TESTNET } from "./config.js";
if (NET.name !== "testnet") throw new Error("The demo runs on testnet only (it spends test USDC).");
import { baseClients, evmToBytes32, landfallHook, stellarInvoke, strkeyToBytes32, waitForAttestation } from "./lib.js";

const OWNER = "GDBPIZC56HO7UHI3JPSGREXGVRADC4RRBWEO7AJ4C2V6VJK2ARYNBXVW";
const PAYER = "GBMAUQWZC2MOEGUWQMN2THHF5KEMECCH3BG4VPI4UFS4TXAMCSZYUEMD";
const USDC_SAC = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";
const proof: [string, string][] = [];
const step = (n: number, s: string) => console.log(`\n\x1b[36m${n}. ${s}\x1b[0m`);

async function lastTx(account: string): Promise<string> {
  const r = await fetch(`https://horizon-testnet.stellar.org/accounts/${account}/transactions?order=desc&limit=1`);
  return ((await r.json()) as { _embedded: { records: { hash: string }[] } })._embedded.records[0].hash;
}
function invoice(id: string) {
  const out = execFileSync(
    "stellar",
    ["contract", "invoke", "--id", TESTNET.stellar.landfall, "--source", TESTNET.stellar.operator, "--network", "testnet", "--send=no", "--", "invoice", "--id", id],
    { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
  );
  return JSON.parse(out.trim().split("\n").pop()!) as Record<string, string>;
}
function show(id: string) {
  const i = invoice(id);
  const f = (v: string) => (Number(v) / 1e7).toFixed(5);
  console.log(`   invoice #${id}: ${i.status} · received ${f(i.received)} · applied ${f(i.applied)} · surplus ${f(i.surplus)} · refunded ${f(i.refunded)}`);
  return i;
}
function wAddress(contract: string, id: bigint): string {
  // StrKey W: version 22<<3, payload = contract id ‖ u64 BE, CRC16-XModem
  const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const payload = Buffer.concat([Buffer.from(strkeyToBytes32(contract).slice(2), "hex"), Buffer.alloc(8)]);
  payload.writeBigUInt64BE(id, 32);
  const data = Buffer.concat([Buffer.from([22 << 3]), payload]);
  let crc = 0;
  for (const b of data) {
    crc ^= b << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  const full = Buffer.concat([data, Buffer.from([crc & 0xff, crc >> 8])]);
  let bits = 0, value = 0, out = "";
  for (const b of full) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += A[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  return bits > 0 ? out + A[(value << (5 - bits)) & 31] : out;
}

// 1. Issue
step(1, "Owner issues a 1.50 USDC invoice on Stellar");
const ref = createHash("sha256").update(`demo-${Date.now()}`).digest("hex");
const id = stellarInvoke(TESTNET.stellar.operator, "create_invoice", ["--amount", "15000000", "--due", "0", "--reference", ref]).replace(/"/g, "");
proof.push(["create_invoice", await lastTx(OWNER)]);
show(id);

// 2. W address
const w = wAddress(TESTNET.stellar.landfall, BigInt(id));
step(2, `Stellar payer sends 0.50 USDC to the invoice's own W address (no memo)\n   ${w}`);
execFileSync("stellar", ["contract", "invoke", "--id", USDC_SAC, "--source", TESTNET.stellar.submitter, "--network", "testnet", "--", "transfer", "--from", PAYER, "--to", w, "--amount", "5000000"], { stdio: ["ignore", "pipe", "pipe"] });
proof.push(["W transfer", await lastTx(PAYER)]);
console.log("   relayer pass (attribution)…");
execFileSync(process.execPath, ["--import", "tsx", "src/relayer.ts", "--once"], { stdio: ["ignore", "pipe", "pipe"], env: process.env });
proof.push(["attribute (relayer)", await lastTx(OWNER)]);
show(id);

// 3. CCTP from Base Sepolia with refund route
step(3, "Base Sepolia payer burns 1.20 USDC via CCTP to Landfall, with a refund route");
const { account, pub, wallet } = baseClients();
const amount = parseUnits("1.2", 6);
const usdc = TESTNET.base.usdc as Hex;
const messenger = TESTNET.base.tokenMessenger as Hex;
const landfall = strkeyToBytes32(TESTNET.stellar.landfall);
const approve = await wallet.writeContract({ address: usdc, abi: erc20Abi, functionName: "approve", args: [messenger, amount] });
await pub.waitForTransactionReceipt({ hash: approve });
const burn = await wallet.writeContract({
  address: messenger,
  abi: parseAbi(["function depositForBurnWithHook(uint256,uint32,bytes32,address,bytes32,uint256,uint32,bytes)"]),
  functionName: "depositForBurnWithHook",
  args: [amount, 27, landfall, usdc, landfall, 1000n, 1000, landfallHook(BigInt(id), { domain: 6, to: evmToBytes32(account.address) })],
});
await pub.waitForTransactionReceipt({ hash: burn });
proof.push(["Base burn", burn]);
console.log("   waiting for Circle attestation, then settle_cctp…");
const m = await waitForAttestation(6, burn);
stellarInvoke(TESTNET.stellar.submitter, "settle_cctp", ["--message", m.message.slice(2), "--attestation", m.attestation.slice(2)]);
proof.push(["settle_cctp", await lastTx(PAYER)]);
show(id);

// 4. Refund to origin
step(4, "Operator refunds the surplus to the payer on Base Sepolia");
stellarInvoke(TESTNET.stellar.operator, "refund_cctp", ["--by", OWNER, "--id", id, "--max_fee", "0"]);
const refundTx = await lastTx(OWNER);
proof.push(["refund_cctp", refundTx]);
const rm = await waitForAttestation(27, refundTx);
const before = await pub.readContract({ address: usdc, abi: erc20Abi, functionName: "balanceOf", args: [account.address] });
const recv = await wallet.writeContract({
  address: TESTNET.base.messageTransmitter as Hex,
  abi: parseAbi(["function receiveMessage(bytes,bytes) returns (bool)"]),
  functionName: "receiveMessage",
  args: [rm.message, rm.attestation],
});
await pub.waitForTransactionReceipt({ hash: recv });
const after = await pub.readContract({ address: usdc, abi: erc20Abi, functionName: "balanceOf", args: [account.address] });
proof.push(["Base receiveMessage", recv]);
console.log(`   Base payer balance ${Number(before) / 1e6} → ${Number(after) / 1e6} USDC`);
const final = show(id);

console.log("\n\x1b[32mProof\x1b[0m");
for (const [k, h] of proof) {
  const url = h.startsWith("0x") ? `${TESTNET.base.explorer}/tx/${h}` : `${TESTNET.stellar.explorer}/tx/${h}`;
  console.log(`  ${k.padEnd(22)} ${url}`);
}
console.log(`  receipt                https://landfall-tau.vercel.app/receipt?id=${id}`);
if (final.status !== "Paid") process.exitCode = 1;
