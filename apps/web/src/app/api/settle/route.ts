import { fail, invoiceRequest } from "@/lib/server/request";
import { advance } from "@/lib/server/settle";

export const maxDuration = 60;

/** POST { account, id, refundTo? }: moves that invoice's payment forward one step and says where it is. */
export async function POST(req: Request) {
  const r = await invoiceRequest(req);
  if (r instanceof Response) return r;
  try {
    return Response.json(await advance(r.account, r.id, r.refundTo));
  } catch (e) {
    const why = e instanceof Error ? e.message : String(e);
    return /Contract, #1\)/.test(why) ? fail(404, "No such invoice.") : fail(503, "A network did not answer. Try again in a moment.");
  }
}
