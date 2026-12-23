import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import type { Hex } from "viem";
import { EVM_KEY_FILE, KEY_DIR } from "./config.js";

// Creates an EVM key OUTSIDE the repo (file mode 600). Default: the Base Sepolia test key.
// `--mainnet` creates the separate mainnet relayer key (same address on every EVM chain).
const mainnet = process.argv.includes("--mainnet");
const file = mainnet ? join(KEY_DIR, "evm-mainnet.key") : EVM_KEY_FILE;
mkdirSync(KEY_DIR, { recursive: true });
if (!existsSync(file)) {
  writeFileSync(file, generatePrivateKey() + "\n", { mode: 0o600 });
  console.log(`Created new ${mainnet ? "MAINNET" : "test"} key.`);
}
const acct = privateKeyToAccount(readFileSync(file, "utf8").trim() as Hex);
console.log(`${mainnet ? "EVM mainnet relayer" : "Base Sepolia test"} address: ${acct.address}`);
