import { connection } from "next/server";
import { sweep } from "@/lib/server/sweep";

export const maxDuration = 60;

/** Running it again is harmless, so it needs no password; this only stops one server repeating itself. */
const EVERY_MS = 60_000;
let last = 0;

/**
 * Finish payments and refunds whose page was closed. GitHub calls POST every ten minutes or so (.github/workflows/sweep.yml),
 * but may skip runs, so Vercel also calls GET once a day (vercel.json). A run looks back one day.
 */
export async function POST() {
  if (Date.now() - last < EVERY_MS) return Response.json({ skipped: "ran less than a minute ago" });
  last = Date.now();
  return Response.json(await sweep());
}

export async function GET() {
  await connection(); // never answered from the build
  return POST();
}