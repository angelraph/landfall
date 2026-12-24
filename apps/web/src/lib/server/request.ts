import "server-only";
import { getAddress, isAddress, zeroAddress, type Hex } from "viem";
import { hasKeys, serviceFor, type Service } from "./chains";
import { isServed } from "./settle";
import { isContractId } from "./stellar";

export type InvoiceRequest = { service: Service; account: string; id: number; refundTo: Hex; leaving: boolean };

export const fail = (status: number, error: string) => Response.json({ error }, { status });

/** Checks the body of a request about one invoice. Returns a Response when it should be refused. */
export async function invoiceRequest(req: Request): Promise<InvoiceRequest | Response> {
  const b = (await req.json().catch(() => null)) as { account?: unknown; id?: unknown; refundTo?: unknown; network?: unknown; leaving?: unknown } | null;
  if (!b || typeof b !== "object") return fail(400, "Send JSON: { account, id }.");
  if (b.network !== undefined && b.network !== "testnet" && b.network !== "mainnet") return fail(400, "network must be testnet or mainnet.");
  const service = serviceFor(b.network ?? "testnet");
  if (!isContractId(b.account)) return fail(400, "account must be a Landfall contract id (C…).");
  if (typeof b.id !== "number" || !Number.isSafeInteger(b.id) || b.id < 1) return fail(400, "id must be an invoice number.");
  if (b.refundTo && !(typeof b.refundTo === "string" && isAddress(b.refundTo, { strict: false }))) return fail(400, "refundTo must be a 0x address.");
  try {
    if (!(await isServed(service, b.account))) return fail(404, "This contract was not opened with Landfall.");
  } catch {
    return fail(503, "Stellar did not answer. Try again in a moment.");
  }
  if (!hasKeys(service)) return fail(503, "This copy of Landfall has no keys to settle payments with.");
  return { service, leaving: b.leaving === true, account: b.account, id: b.id, refundTo: b.refundTo ? getAddress((b.refundTo as string).toLowerCase()) : zeroAddress };
}
