import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createPublicClient, createWalletClient, http, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { EVM, NET, type EvmChain } from "./config.js";

export function evmAccount() {
  const f = NET.evmKeyFile;
  if (!existsSync(f)) throw new Error(`No EVM key at ${f}. Run: npm run keygen${NET.name === "mainnet" ? " -- --mainnet" : ""}`);
  return privateKeyToAccount(readFileSync(f, "utf8").trim() as Hex);
}

/** Read and write clients for one EVM chain, signing with this network's relayer key. */
export function evmClients(c: EvmChain) {
  const account = evmAccount();
  const transport = http(c.rpc);
  return {
    account,
    pub: createPublicClient({ chain: c.chain, transport }),
    wallet: createWalletClient({ chain: c.chain, transport, account }),
  };
}

/** Clients for the script's chain (LANDFALL_EVM, default Base). Kept under its old name. */
export function baseClients() {
  return evmClients(EVM);
}

/** Stellar strkey (C… or G…) → 32-byte payload as 0x hex, for CCTP bytes32 fields. */
export function strkeyToBytes32(key: string): Hex {
  const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = 0;
  let value = 0;
  const raw: number[] = [];
  for (const ch of key) {
    value = (value << 5) | ALPHABET.indexOf(ch);
    bits += 5;
    if (bits >= 8) {
      raw.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return ("0x" + Buffer.from(raw.slice(1, 33)).toString("hex")) as Hex;
}

export function evmToBytes32(addr: string): Hex {
  return ("0x" + addr.toLowerCase().replace(/^0x/, "").padStart(64, "0")) as Hex;
}

/** Landfall hook: "LANDFALL" | 1 | invoice u64 BE [| refund domain u32 BE | refund_to bytes32]. */
export function landfallHook(invoiceId: bigint, refund?: { domain: number; to: Hex }): Hex {
  const b = Buffer.alloc(refund ? 53 : 17);
  b.write("LANDFALL", 0, "ascii");
  b[8] = 1;
  b.writeBigUInt64BE(invoiceId, 9);
  if (refund) {
    b.writeUInt32BE(refund.domain, 17);
    Buffer.from(refund.to.slice(2), "hex").copy(b, 21);
  }
  return ("0x" + b.toString("hex")) as Hex;
}

export type IrisMessage = { message: Hex; attestation: Hex | "PENDING"; status: string; eventNonce?: string };

/** Poll Circle IRIS until the burn in `txHash` on `sourceDomain` is attested. */
export async function waitForAttestation(sourceDomain: number, txHash: string, timeoutMs = 30 * 60_000) {
  const url = `${NET.iris}/v2/messages/${sourceDomain}?transactionHash=${txHash}`;
  const t0 = Date.now();
  let last = "";
  while (Date.now() - t0 < timeoutMs) {
    const r = await fetch(url);
    if (r.ok) {
      const j = (await r.json()) as { messages?: IrisMessage[] };
      const m = j.messages?.[0];
      if (m && m.status === "complete" && m.attestation && m.attestation !== "PENDING") return m as { message: Hex; attestation: Hex };
      const s = m?.status ?? `http ${r.status}`;
      if (s !== last) console.log(`  IRIS: ${s}`);
      last = s;
    } else if (r.status !== 404) {
      console.log(`  IRIS http ${r.status}`);
    }
    await new Promise((res) => setTimeout(res, 5000));
  }
  throw new Error("Timed out waiting for Circle attestation");
}

/** Invoke a Landfall function with the stellar CLI (keys stay in the CLI's own store). */
export function stellarInvoke(source: string, fn: string, args: string[]): string {
  const out = execFileSync(
    "stellar",
    ["contract", "invoke", "--id", NET.stellar.landfall, "--source", source, "--network", NET.name, "--", fn, ...args],
    // The CLI bids 100 stroops by default, which mainnet rejects when it is busy. This is a cap (0.001 XLM).
    { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { STELLAR_INCLUSION_FEE: "10000", ...process.env } },
  );
  return out.trim();
}
