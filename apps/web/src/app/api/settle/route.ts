import { after } from "next/server";
import { fail, invoiceRequest } from "@/lib/server/request";
import { advance, seeThrough } from "@/lib/server/settle";

export const maxDuration = 300;

/** Payments being seen through for people who left the page. A few at a time; the sweep is there for the rest. */
const leaving = new Set<string>();

/**
 * POST { account, id, refundTo?, network? }: moves that invoice's payment forward one step and says where it is.
 * With `leaving: true` the pay page is being closed: the server keeps looking for four minutes, so the payment finishes.
 */
export async function POST(req: Request) {
  const r = await invoiceRequest(req);
  if (r instanceof Response) return r;
  if (r.leaving) {
    const key = `${r.account}:${r.id}:${r.refundTo}`;
    if (leaving.size < 10 && !leaving.has(key)) {
      leaving.add(key);
      after(() => seeThrough(r.service, r.account, r.id, r.refundTo, 240).finally(() => leaving.delete(key)));
    }
    return new Response(null, { status: 202 });
  }
  try {
    return Response.json(await advance(r.service, r.account, r.id, r.refundTo));
  } catch (e) {
    const why = e instanceof Error ? e.message : String(e);
    return /Contract, #1\)/.test(why) ? fail(404, "No such invoice.") : fail(503, "A network did not answer. Try again in a moment.");
  }
}
