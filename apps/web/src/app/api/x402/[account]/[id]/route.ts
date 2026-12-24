import { decodePaymentSignatureHeader, encodePaymentRequiredHeader, encodePaymentResponseHeader } from "@x402/core/http";
import type { PaymentPayload } from "@x402/core/types";
import { hostedKeypair, isContractId, view } from "@/lib/server/stellar";
import { fail } from "@/lib/server/request";
import { isServed, readInvoice } from "@/lib/server/settle";
import { PaymentRefused, payWithX402, requirements } from "@/lib/server/x402";
import { TESTNET } from "@/lib/server/chains";
import { SITE_URL } from "@/lib/config";

export const maxDuration = 60;

const dollars = (units: bigint) => `${units / 10_000_000n}.${String(units % 10_000_000n).padStart(7, "0").replace(/0{1,5}$/, "")}`;

/** GET with no payment says what is owed (402). GET with an x402 payment pays it and returns the receipt (200). */
export async function GET(req: Request, { params }: { params: Promise<{ account: string; id: string }> }) {
  const { account, id: rawId } = await params;
  const id = Number(rawId);
  if (!isContractId(account) || !Number.isSafeInteger(id) || id < 1) return fail(400, "Use /api/x402/{business contract}/{invoice number}.");
  let inv: Awaited<ReturnType<typeof readInvoice>>;
  try {
    if (!(await isServed(TESTNET, account))) return fail(404, "This contract was not opened with Landfall.");
    inv = await readInvoice(TESTNET, account, id);
  } catch (e) {
    return /Contract, #1\)/.test(String(e)) ? fail(404, "No such invoice.") : fail(503, "Stellar's test network did not answer. Try again in a moment.");
  }
  const receipt = (status: string, more = {}) => ({ invoice: id, business: account, status, receipt: `${SITE_URL}/receipt?m=${account}&id=${id}&net=testnet`, ...more });
  if (inv.status === "Void") return fail(410, "The business cancelled this invoice.");
  const due = inv.amount - inv.applied;
  if (due <= 0n) return Response.json(receipt(inv.status)); // already paid: nothing is charged twice

  const ask = (error: string) => {
    const body = {
      x402Version: 2,
      error,
      resource: { url: `${SITE_URL}/api/x402/${account}/${id}`, description: `Invoice ${id}: ${dollars(due)} USDC to pay`, mimeType: "application/json" },
      accepts: [requirements(account, due)],
    };
    return Response.json(body, { status: 402, headers: { "PAYMENT-REQUIRED": encodePaymentRequiredHeader(body), "Cache-Control": "no-store" } });
  };
  const header = req.headers.get("PAYMENT-SIGNATURE");
  if (!header) return ask("Payment required");
  let payment: PaymentPayload;
  try {
    payment = decodePaymentSignatureHeader(header);
    if (!payment?.accepted || !payment.payload) throw new Error();
  } catch {
    return fail(400, "The PAYMENT-SIGNATURE header is not a valid x402 payment.");
  }
  try {
    if (String(await view(TESTNET, account, "operator")) !== hostedKeypair(TESTNET).publicKey()) return fail(409, "This business does not take x402 payments here. Pay its invoice address instead.");
    const { tx, payer } = await payWithX402(account, id, due, payment);
    const settled = encodePaymentResponseHeader({ success: true, transaction: tx, network: "stellar:testnet", payer });
    const now = await readInvoice(TESTNET, account, id).catch(() => null); // the money has moved: a slow read must not look like a failure
    return Response.json(receipt(now?.status ?? "Paid", { tx, explorer: `${TESTNET.net.explorer}/tx/${tx}` }), { headers: { "PAYMENT-RESPONSE": settled } });
  } catch (e) {
    if (e instanceof PaymentRefused) return ask(e.message);
    console.error("x402", e);
    return fail(503, "The payment was not confirmed. Check the invoice before you pay again.");
  }
}
