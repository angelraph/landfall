import { fail } from "@/lib/server/request";
import { relay, Refused } from "@/lib/server/relay";

export const maxDuration = 60;

/**
 * POST { func, auth }: submit a call a passkey has already approved, and pay its network fee. The service signs only
 * as the fee payer, so it can't change the call or make one of its own on anyone's behalf.
 */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => null)) as { func?: unknown; auth?: unknown } | null;
  if (typeof b?.func !== "string" || b.func.length > 4_000 || !Array.isArray(b.auth) || b.auth.length > 3 || !b.auth.every((a) => typeof a === "string" && a.length < 8_000)) {
    return fail(400, "Send JSON: { func, auth }.");
  }
  try {
    return Response.json(await relay(b.func, b.auth as string[]));
  } catch (e) {
    if (e instanceof Refused) return fail(400, e.message);
    const why = e instanceof Error ? e.message : String(e);
    // Contract errors are for the page to explain; anything else is the network's.
    const contract = why.match(/Error\(Contract, #\d+\)/)?.[0];
    console.error("relay", why.split("\n")[0].slice(0, 200));
    return contract ? fail(422, contract) : fail(503, "Stellar's test network did not accept this. Please try again.");
  }
}
