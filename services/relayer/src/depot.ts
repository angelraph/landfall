import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { NET } from "./config.js";
import { encodeAbiParameters, getContractAddress, keccak256, parseAbi, type Hex } from "viem";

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

let creationCode: Hex | null = null;
function depotCreationCode(): Hex {
  if (!creationCode) {
    const p = join(dirname(fileURLToPath(import.meta.url)), "depot-artifact.json");
    creationCode = JSON.parse(readFileSync(p, "utf8")).creationCode as Hex;
  }
  return creationCode;
}

/** Mirrors DepotFactory.depotAddress: CREATE2(factory, keccak(abi.encode(id, refundTo)), initCode). */
export function depotAddress(factory: Hex, invoiceId: bigint, refundTo: Hex): Hex {
  const args = encodeAbiParameters([{ type: "uint64" }, { type: "address" }], [invoiceId, refundTo]);
  const salt = keccak256(args);
  const bytecode = (depotCreationCode() + args.slice(2)) as Hex;
  return getContractAddress({ opcode: "CREATE2", from: factory, salt, bytecode });
}

export const FACTORY_ABI = parseAbi([
  "function flush(uint64 invoiceId, address refundTo, uint256 maxFee, uint32 finality) returns (address depot, uint256 amount)",
  "function depotAddress(uint64 invoiceId, address refundTo) view returns (address)",
  "function maxFeeBpsX100() view returns (uint256)",
]);

export const ZERO: Hex = "0x0000000000000000000000000000000000000000";
