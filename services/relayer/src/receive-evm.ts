/**
 * Complete a Stellar → EVM CCTP refund: fetch the attestation for the Stellar burn
 * and call MessageTransmitterV2.receiveMessage on that chain (anyone may call it).
 * Usage: npm run receive:evm -- <stellarTxHash>
 */
import { erc20Abi, parseAbi, type Hex } from "viem";
import { EVM, NET } from "./config.js";
import { baseClients, waitForAttestation } from "./lib.js";

const ABI = parseAbi(["function receiveMessage(bytes message, bytes attestation) returns (bool)"]);
const tx = process.argv[2];
if (!tx) {
  console.error("usage: receive:evm <stellarTxHash>");
  process.exit(1);
}
// IRIS indexes Stellar transactions by their bare hex hash (no 0x prefix).
const bare = tx.replace(/^0x/, "");
console.log(`Waiting for Circle to attest Stellar burn ${bare} …`);
const m = await waitForAttestation(NET.stellar.domain, bare);
const { account, pub, wallet } = baseClients();
const usdc = EVM.usdc as Hex;
const before = await pub.readContract({ address: usdc, abi: erc20Abi, functionName: "balanceOf", args: [account.address] });
const hash = await wallet.writeContract({
  address: EVM.messageTransmitter as Hex,
  abi: ABI,
  functionName: "receiveMessage",
  args: [m.message, m.attestation],
});
const rc = await pub.waitForTransactionReceipt({ hash });
const after = await pub.readContract({ address: usdc, abi: erc20Abi, functionName: "balanceOf", args: [account.address] });
console.log(`receiveMessage ${rc.status}: ${EVM.explorer}/tx/${hash}`);
console.log(`Relayer key's own USDC on ${EVM.name}: ${Number(before) / 1e6} → ${Number(after) / 1e6} (a refund goes to the payer, not here)`);
