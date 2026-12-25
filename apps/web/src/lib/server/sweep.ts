import "server-only";
import { StrKey, scValToNative } from "@stellar/stellar-sdk/base";
import { DAY, TESTNET, type Service } from "./chains";
import { findDeposits, withMoneyWaiting, type OpenInvoice } from "./depots";
import { advance, attestation, flushes, isServed, nonceOf, recentEvents, symbol } from "./settle";
import { address, bytes, view } from "./stellar";
import { zeroAddress, type Hex } from "viem";

/** Only the newest unsettled moves are checked on each run; a run every few minutes sees them all. */
const MAX_MOVES = 60;
/** The contracts that issued an invoice most recently, whose direct Stellar payments are looked for. */
const MAX_ACCOUNTS = 100;
/** The newest invoices whose deposit addresses are looked for, and how long that search may take. */
const MAX_INVOICES = 300;
const SEARCH_MS = 20_000;
/** How many of the project's own newest invoices are looked at on mainnet. */
const MAX_NEWEST = 15;
/** Stop starting new work after this long, so the request ends inside its limit. */
const BUDGET_MS = 35_000;

/**
 * Finishes payments and refunds whose page was closed: money waiting at a deposit address, money already on its way to
 * Stellar, direct transfers not yet credited, and refunds not yet delivered.
 */
export async function sweep(s: Service) {
  const started = Date.now();
  const found = new Set<string>(); // "contract:invoice:refund address"
  const add = (account: string, id: unknown, refundTo: string = zeroAddress) => found.add(`${account}:${id}:${refundTo}`);
  const problems: string[] = [];
  const look = async (what: string, find: () => Promise<void>) => {
    try {
      await find();
    } catch (e) {
      problems.push(`${what}: ${(e instanceof Error ? e.message : String(e)).split("\n")[0].slice(0, 120)}`);
    }
  };

  // Too much USDC moves on mainnet to read every transfer, so there an address with a way back is only found by the pay
  // page or services/relayer. The addresses for exchanges and apps are known, and looked at directly.
  const everyTransfer = s === TESTNET;
  if (s.net.depot!.ownFactory) {
    // The project's own contract keeps the first factory. Its newest invoices are known, and each is looked at in full.
    await look("own invoices", async () => {
      const next = Number(await view(s, s.net.landfall!, "next_id"));
      for (let id = next - 1; id >= Math.max(1, next - MAX_NEWEST); id--) add(s.net.landfall!, id);
    });
  }
  if (!s.net.accounts) return finish();

  const created = recentEvents(s, null, [[symbol("invoice_created"), "*"]], 6 * DAY);
  created.catch(() => {}); // reported by the searches that need it
  await Promise.all([
    ...s.chains.map((c) =>
      look(c.name, async () => {
        const logs = await flushes(s, c, DAY);
        await Promise.all(
          logs.slice(-MAX_MOVES).map(async (l) => {
            const m = await attestation(s, c.domain, l.transactionHash);
            if (!m || (await view(s, s.net.cctp.messageTransmitter, "is_nonce_used", bytes(nonceOf(m.message))))) return;
            add(StrKey.encodeContract(Buffer.from(l.args.landfall!.slice(2), "hex")), l.args.invoiceId);
          }),
        );
      }),
    ),
    ...s.chains.map((c) =>
      look(`${c.name} deposits`, async () => {
        const invoices: OpenInvoice[] = (await created).map((ev) => ({ account: String(ev.contractId), id: Number(scValToNative(ev.topic[1])) })).reverse();
        if (!everyTransfer) {
          const theirs = invoices.filter((i) => i.account !== s.net.landfall);
          for (const i of await withMoneyWaiting(s, c, theirs.slice(0, MAX_INVOICES))) add(i.account, i.id);
          return;
        }
        const { deposits, missed } = await findDeposits(c, invoices.slice(0, MAX_INVOICES), started + SEARCH_MS);
        for (const d of deposits) add(d.account, d.id, d.refundTo);
        if (missed) problems.push(`${c.name} deposits: no time for the ${missed} oldest invoices`);
      }),
    ),
    look("direct transfers", async () => {
      // There are too many USDC transfers to read them all, so ask only about contracts that issued an invoice lately.
      const accounts = [...new Set((await created).map((ev) => String(ev.contractId)))].slice(-MAX_ACCOUNTS);
      for (let i = 0; i < accounts.length; i += 25) {
        const topics = accounts.slice(i, i + 25).map((a) => [symbol("transfer"), "*", address(a).toXDR("base64"), "*"]);
        for (const ev of await recentEvents(s, s.net.usdc, topics, DAY)) {
          const v = scValToNative(ev.value);
          if (v && typeof v === "object" && v.to_muxed_id !== undefined) add(String(scValToNative(ev.topic[2])), v.to_muxed_id);
        }
      }
    }),
    look("refunds", async () => {
      for (const ev of await recentEvents(s, null, [[symbol("surplus_refunded"), "*"]], DAY)) {
        add(String(ev.contractId), scValToNative(ev.topic[1]));
      }
    }),
  ]);

  return finish();

  async function finish() {
    const done: { account: string; id: number; status: string; waiting: string[] }[] = [];
    const queue = [...found];
    const total = queue.length;
    const worker = async () => {
      for (let key = queue.shift(); key && Date.now() - started < BUDGET_MS; key = queue.shift()) {
        const [account, n, refundTo] = key.split(":");
        const id = Number(n);
        if (!Number.isSafeInteger(id) || id < 1) continue;
        await look(`invoice ${id}`, async () => {
          if (!(await isServed(s, account))) return;
          const p = await advance(s, account, id, refundTo as Hex);
          done.push({ account, id, status: p.status, waiting: p.waiting });
        });
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    return { found: total, checked: done, problems, seconds: Math.round((Date.now() - started) / 1000) };
  }
}