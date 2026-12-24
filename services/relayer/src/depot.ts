import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { NET } from "./config.js";
import { keccak_256 } from "@noble/hashes/sha3.js";
import { bytesToHex, getCreate2Address, hexToBytes, parseAbi, type Hex } from "viem";

/**
 * DepotFactory for this network (contracts/evm-depot), from src/depot-deployment.<network>.json:
 * { factory, chains: { <evm key>: <deploy tx> } }. The same-address factory has one address on every chain.
 */
type DepotDeployment = { factory: Hex; chains: Record<string, string> };
const DEPLOYMENT: DepotDeployment | undefined = readDeployment();
export const DEPOT_FACTORY = (process.env.DEPOT_FACTORY as Hex | undefined) ?? DEPLOYMENT?.factory;
/** EVM chains (by key) where the factory is deployed. */
export const DEPOT_CHAINS = new Set(Object.keys(DEPLOYMENT?.chains ?? {}));

function readDeployment(): DepotDeployment | undefined {
  try {
    const p = join(dirname(fileURLToPath(import.meta.url)), `depot-deployment.${NET.name}.json`);
    return JSON.parse(readFileSync(p, "utf8"));
  } catch {
    return undefined;
  }
}

type Hasher = ReturnType<typeof keccak_256.create>;
let codeHashed: Hasher | null = null;
/** keccak state after the depot's creation code. Every address needs it, so it is hashed once and copied. */
function afterCode(): Hasher {
  if (!codeHashed) {
    const p = join(dirname(fileURLToPath(import.meta.url)), "depot-artifact.json");
    codeHashed = keccak_256.create().update(hexToBytes(JSON.parse(readFileSync(p, "utf8")).creationCode as Hex));
  }
  return codeHashed.clone();
}

/** Mirrors DepotFactory.depotAddress: CREATE2(factory, keccak(abi.encode(id, refundTo)), initCode). */
export function depotAddress(factory: Hex, invoiceId: bigint, refundTo: Hex): Hex {
  const args = new Uint8Array(64);
  new DataView(args.buffer).setBigUint64(24, invoiceId);
  args.set(hexToBytes(refundTo), 44);
  return getCreate2Address({ from: factory, salt: bytesToHex(keccak_256(args)), bytecodeHash: bytesToHex(afterCode().update(args).digest()) });
}
export const FACTORY_ABI = parseAbi([
  "function flush(uint64 invoiceId, address refundTo, uint256 maxFee, uint32 finality) returns (address depot, uint256 amount)",
  "function depotAddress(uint64 invoiceId, address refundTo) view returns (address)",
  "function maxFeeBpsX100() view returns (uint256)",
]);

export const ZERO: Hex = "0x0000000000000000000000000000000000000000";
