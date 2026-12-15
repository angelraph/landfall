import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { encodeAbiParameters, getContractAddress, keccak256, parseAbi, type Hex } from "viem";

/** Base Sepolia DepotFactory (contracts/evm-depot). Set after deployment. */
export const DEPOT_FACTORY = (process.env.DEPOT_FACTORY ?? readDeployed()) as Hex | undefined;

function readDeployed(): string | undefined {
  try {
    const p = join(dirname(fileURLToPath(import.meta.url)), "depot-deployment.json");
    return JSON.parse(readFileSync(p, "utf8")).factory;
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
