import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import type { Hex } from "viem";
import { EVM_KEY_FILE, KEY_DIR } from "./config.js";

// Creates a throwaway Base Sepolia TEST key outside the repo. Never use it for real funds.
mkdirSync(KEY_DIR, { recursive: true });
if (!existsSync(EVM_KEY_FILE)) {
  writeFileSync(EVM_KEY_FILE, generatePrivateKey() + "\n", { mode: 0o600 });
  console.log("Created new test key.");
}
const acct = privateKeyToAccount(readFileSync(EVM_KEY_FILE, "utf8").trim() as Hex);
console.log(`Base Sepolia test address: ${acct.address}`);
