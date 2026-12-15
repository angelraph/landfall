import type { NetworkConfig } from "./config";

type Depot = NonNullable<NetworkConfig["depot"]>;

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

export const isEvmAddress = (a: string) => /^0x[0-9a-fA-F]{40}$/.test(a);

/** DepotFactory.depotAddress(invoiceId, refundTo), read live from the factory. */
export async function depotAddress(d: Depot, invoiceId: number, refundTo?: string): Promise<string> {
  const to = refundTo && isEvmAddress(refundTo) ? refundTo : "0x0000000000000000000000000000000000000000";
  const out = await ethCall(d.rpc, d.factory, "0x8226e187" + word(invoiceId.toString(16)) + word(to));
  return "0x" + out.slice(-40);
}

/** USDC waiting at an address (6 decimals). */
export async function evmUsdcBalance(d: Depot, owner: string): Promise<bigint> {
  return BigInt(await ethCall(d.rpc, d.usdc, "0x70a08231" + word(owner)));
}
