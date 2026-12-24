import "server-only";
import { getAddress, isAddress, zeroAddress, type Hex } from "viem";
import { isServed } from "./settle";
import { isContractId } from "./stellar";

export type InvoiceRequest = { account: string; id: number; refundTo: Hex };

export const fail = (status: number, error: string) => Response.json({ error }, { status });

/** Checks the body of a request about one invoice. Returns a Response when it should be refused. */
export async function invoiceRequest(req: Request): Promise<InvoiceRequest | Response> {
  const b = (await req.json().catch(() => null)) as { account?: unknown; id?: unknown; refundTo?: unknown } | null;
  if (!b || typeof b !== "object") return fail(400, "Send JSON: { account, id }.");
  if (!isContractId(b.account)) return fail(400, "account must be a Landfall contract id (C…).");
  if (typeof b.id !== "number" || !Number.isSafeInteger(b.id) || b.id < 1) return fail(400, "id must be an invoice number.");
  if (b.refundTo && !(typeof b.refundTo === "string" && isAddress(b.refundTo, { strict: false }))) return fail(400, "refundTo must be a 0x address.");
  try {
    if (!(await isServed(b.account))) return fail(404, "This contract was not opened with Landfall.");
  } catch {
    return fail(503, "Stellar's test network did not answer. Try again in a moment.");
  }
  return { account: b.account, id: b.id, refundTo: b.refundTo ? getAddress((b.refundTo as string).toLowerCase()) : zeroAddress };
}
