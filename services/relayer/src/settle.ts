/**
 * Wait for Circle's attestation of a Base Sepolia burn, then settle it on Stellar.
 * Anyone can do this: Landfall checks the message itself.
 * Usage: npm run settle -- <baseBurnTxHash>
 */
import { TESTNET } from "./config.js";
import { stellarInvoke, waitForAttestation } from "./lib.js";

const tx = process.argv[2];
if (!tx) {
  console.error("usage: settle <baseBurnTxHash>");
  process.exit(1);
}
console.log(`Waiting for Circle to attest ${tx} …`);
const m = await waitForAttestation(TESTNET.base.domain, tx);
console.log(`Attested. message ${(m.message.length - 2) / 2} bytes, attestation ${(m.attestation.length - 2) / 2} bytes`);
const out = stellarInvoke(TESTNET.stellar.submitter, "settle_cctp", [
  "--message",
  m.message.slice(2),
  "--attestation",
  m.attestation.slice(2),
]);
console.log(`settle_cctp → ${out || "(ok)"}`);
