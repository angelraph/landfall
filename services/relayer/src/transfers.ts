/**
 * Reading Stellar's event log in small steps. Mainnet USDC has so many transfers that asking for days of them at once is
 * refused ("exceeded processing limit"), and the public servers behind one address are not all equally up to date.
 */
import type { Api, Server } from "@stellar/stellar-sdk/rpc";
import { ledgerRange } from "../../../packages/sdk/src/events.js";

/** Ledgers read per request, about an hour and a half. If a server refuses, the step is halved. */
const STEP = 1_000;
const SMALLEST_STEP = 50;
/** Read this many ledgers again each time (about two minutes), in case a server answered before it had them all. */
const REREAD = 24;
const LIMIT = 1_000;

type Reader = Pick<Server, "getEvents" | "getLatestLedger">;
type Filters = Api.GetEventsRequest["filters"];

/** An error as one line. RPC errors are plain objects, not Errors. */
export const reason = (e: unknown) => String((e as { message?: string })?.message ?? e).split("\n")[0];

/**
 * Hand every event from ledger `from` to the newest one to `each`, in order, and save the place after each step.
 * If `each` returns false or anything throws, the place stays, so the step is read again next time.
 */
export async function readForward(
  rpc: Reader,
  { filters, from, each, save, log }: { filters: Filters; from: number; each: (ev: Api.EventResponse) => Promise<boolean>; save: (ledger: number) => void; log: (m: string) => void },
) {
  const latest = (await rpc.getLatestLedger()).sequence;
  let start = Math.max(1, Math.min(from, latest) - REREAD);
  let step = STEP;
  while (start <= latest) {
    const end = Math.min(start + step, latest + 1); // endLedger itself is not included
    let res: Api.GetEventsResponse;
    try {
      res = await rpc.getEvents({ startLedger: start, endLedger: end, filters, limit: LIMIT });
    } catch (e) {
      const range = ledgerRange(e);
      if (range && start < range.oldest) {
        log(`w: events before ledger ${range.oldest} are no longer served; ledgers ${start} to ${range.oldest} were NOT checked`);
        start = range.oldest + 100; // the window moves while we read
        continue;
      }
      if (range) return; // this server is behind; the next pass asks again
      if (/processing limit/.test(reason(e)) && step > SMALLEST_STEP) {
        step = Math.floor(step / 2);
        continue;
      }
      throw e;
    }
    for (const ev of res.events) if (!(await each(ev))) return;
    // A full page may have stopped early, and a server that is behind has only answered up to its own newest ledger.
    const last = res.events.at(-1)?.ledger ?? start;
    const next = res.events.length >= LIMIT ? Math.max(last, start + 1) : Math.min(end, res.latestLedger + 1);
    if (next <= start) return;
    start = next;
    save(start);
  }
}
