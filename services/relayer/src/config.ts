import { homedir } from "node:os";
import { join } from "node:path";

/** Base Sepolia ↔ Stellar testnet. Every address is from Circle's CCTP v2 references. */
export const TESTNET = {
  stellar: {
    rpc: "https://soroban-testnet.stellar.org",
    passphrase: "Test SDF Network ; September 2015",
    explorer: "https://stellar.expert/explorer/testnet",
    domain: 27,
    landfall: "CCUW74VFMZNN52XYMT6GFK24S5FATTFRKSRM2M4FUK5YWZUJRTPYM4SO",
    /** stellar-cli identity used to submit settlements (anyone may submit). */
    submitter: process.env.LANDFALL_SUBMITTER ?? "landfall-payer",
    /** stellar-cli identity of the invoice owner/operator (for refunds). */
    operator: process.env.LANDFALL_OPERATOR ?? "landfall-deployer",
  },
  base: {
    rpc: process.env.BASE_SEPOLIA_RPC ?? "https://sepolia.base.org",
    explorer: "https://sepolia.basescan.org",
    domain: 6,
    usdc: "0x036CbD53842c5426634e7929541eC2318f3dCF7e",
    tokenMessenger: "0x8FE6B999Dc680CcFDD5Bf7EB0974218be2542DAA",
    messageTransmitter: "0xE737e5cEBEEBa77EFE34D4aa090756590b1CE275",
  },
  iris: "https://iris-api-sandbox.circle.com",
} as const;

/** Test keys live outside the repository. */
export const KEY_DIR = process.env.LANDFALL_KEY_DIR ?? join(homedir(), ".config", "landfall");
export const EVM_KEY_FILE = join(KEY_DIR, "base-sepolia.key");
