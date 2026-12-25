import { isAddress } from "viem";
import { contractBytes32 } from "./cctp";
import { depotFor, type DepotChain, type NetworkConfig } from "./config";

async function ethCall(rpc: string, to: string, data: string): Promise<string> {
  const r = await fetch(rpc, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_call", params: [{ to, data }, "latest"] }),
  });
  const j = (await r.json()) as { result?: string; error?: { message: string } };
  if (!j.result) throw new Error(j.error?.message ?? "eth_call failed");
  return j.result;
}

const word = (hex: string) => hex.replace(/^0x/, "").toLowerCase().padStart(64, "0");
const ZERO = "0x0000000000000000000000000000000000000000";

/** The capitals in an address are a checksum, so a mistyped one is caught. All lower case carries no checksum and passes. */
export const isEvmAddress = (a: string) => isAddress(a);
/** The right shape, but its capitals say that a character is wrong. */
export const looksMistyped = (a: string) => !isAddress(a) && isAddress(a, { strict: false });

/**
 * An invoice's deposit address, read live from the factory on one chain. DepotFactoryV4 serves every business, so it
 * also takes the business's Landfall contract; the first factory serves one contract only.
 */
export async function depotAddress(net: NetworkConfig, chain: DepotChain, invoiceId: number, refundTo?: string): Promise<string> {
  const depot = depotFor(net, net.landfall!);
  const args = word(invoiceId.toString(16)) + word(refundTo && isEvmAddress(refundTo) ? refundTo : ZERO);
  const data = depot.perAccount ? "0xe270170b" + word(contractBytes32(net.landfall!)) + args : "0x8226e187" + args;
  return "0x" + (await ethCall(chain.rpc, depot.factory, data)).slice(-40);
}
/** USDC waiting at an address on one chain (6 decimals). */
export async function evmUsdcBalance(chain: DepotChain, owner: string): Promise<bigint> {
  return BigInt(await ethCall(chain.rpc, chain.usdc, "0x70a08231" + word(owner)));
}

/** Does `addr` have contract code on this chain? */
export async function hasCode(rpc: string, addr: string): Promise<boolean> {
  const r = await fetch(rpc, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_getCode", params: [addr, "latest"] }),
  });
  const j = (await r.json()) as { result?: string };
  return !!j.result && j.result !== "0x";
}
