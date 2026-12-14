/**
 * Complete a Stellar → Base Sepolia CCTP refund: fetch the attestation for the Stellar burn
 * and call MessageTransmitterV2.receiveMessage on Base Sepolia (anyone may call it).
 * Usage: npm run receive:evm -- <stellarTxHash>
 */
import { erc20Abi, parseAbi, type Hex } from "viem";
import { TESTNET } from "./config.js";
import { baseClients, waitForAttestation } from "./lib.js";

const ABI = parseAbi(["function receiveMessage(bytes message, bytes attestation) returns (bool)"]);
const tx = process.argv[2];
if (!tx) {
  console.error("usage: receive:evm <stellarTxHash>");
  process.exit(1);
}
const hash0x = tx.startsWith("0x") ? tx : `0x${tx}`;
console.log(`Waiting for Circle to attest Stellar burn ${tx} …`);
const m = await waitForAttestation(TESTNET.stellar.domain, hash0x);
const { account, pub, wallet } = baseClients();
const usdc = TESTNET.base.usdc as Hex;
const before = await pub.readContract({ address: usdc, abi: erc20Abi, functionName: "balanceOf", args: [account.address] });
const hash = await wallet.writeContract({
  address: TESTNET.base.messageTransmitter as Hex,
  abi: ABI,
  functionName: "receiveMessage",
  args: [m.message, m.attestation],
});
const rc = await pub.waitForTransactionReceipt({ hash });
const after = await pub.readContract({ address: usdc, abi: erc20Abi, functionName: "balanceOf", args: [account.address] });
console.log(`receiveMessage ${rc.status}: ${TESTNET.base.explorer}/tx/${hash}`);
console.log(`USDC on Base Sepolia: ${Number(before) / 1e6} → ${Number(after) / 1e6}`);
