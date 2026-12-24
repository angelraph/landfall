import { sweep } from "@/lib/server/sweep";

export const maxDuration = 60;

/** Running it again is harmless, so it needs no password; this only stops one server repeating itself. */
const EVERY_MS = 60_000;
let last = 0;

/** POST: finish payments and refunds whose page was closed. Called every few minutes by .github/workflows/sweep.yml. */
export async function POST() {
  if (Date.now() - last < EVERY_MS) return Response.json({ skipped: "ran less than a minute ago" });
  last = Date.now();
  return Response.json(await sweep());
}