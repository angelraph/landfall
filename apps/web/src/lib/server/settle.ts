import "server-only";
import { createHash } from "node:crypto";
import { scValToNative, xdr } from "@stellar/stellar-sdk/base";
import { erc20Abi, zeroAddress, type Hex } from "viem";
import type { Move, Progress, Refund } from "@/lib/progress";
import { CHAINS, DAY, FACTORY_ABI, IRIS, NET, STELLAR_DOMAIN, TRANSMITTER_ABI, hostedEvm, reader, recentLogs, type SourceChain } from "./chains";
import { address, bytes, contractBytes32, hostedKeypair, i128, invokeAnyone, invokeOperator, rpc, sleep, u64, view } from "./stellar";

/**
 * Moves one invoice's payment forward. There is no database: every call works out where the money is from
 * the chains themselves, does whatever is ready, and reports. Calling it twice, or at the same time from
 * two places, is safe, because each step is one the contracts accept only once:
 *   deposit address → flush (nothing left to flush) → Circle → settle_cctp (nonce used once) → credited.
 */

/** Below this (0.01 USDC) a deposit costs more to move than it is worth, so it waits for more. */
const MIN_DEPOSIT = 10_000n;
/** Stellar closes a ledger about every 5 seconds. */
const LEDGER_SECONDS = 5;

const flat = (s: unknown) => String(Array.isArray(s) ? s[0] : s);
const short = (e: unknown) => (e instanceof Error ? e.message : String(e)).split("\n")[0].slice(0, 160);

/** Only contracts opened through the Landfall factory (and the project's own) are served. */
export async function isServed(account: string): Promise<boolean> {
  if (account === NET.landfall) return true;
  return (await view(NET.accounts!.factory, "opened_by", address(account))) != null;
}

export async function readInvoice(account: string, id: number) {
  const inv = await view(account, "invoice", u64(id));
  return {
    status: flat(inv.status),
    amount: BigInt(inv.amount),
    applied: BigInt(inv.applied),
    received: BigInt(inv.received),
    surplus: BigInt(inv.surplus),
    refunded: BigInt(inv.refunded),
    createdAt: Number(inv.created_at),
  };
}

/** How far back to look for an invoice's payments, in seconds: since it was created, but at most a day. */
export const windowFor = (inv: { createdAt: number }) => Math.min(DAY, Math.max(0, Date.now() / 1000 - inv.createdAt) + 600);

export async function depositAddress(c: SourceChain, account: string, id: number, refundTo: Hex): Promise<Hex> {
  return reader(c).readContract({
    address: NET.depot!.factory as Hex,
    abi: FACTORY_ABI,
    functionName: "depotAddress",
    args: [contractBytes32(account), BigInt(id), refundTo],
  });
}

async function fastFeeBps(c: SourceChain): Promise<number> {
  const r = await fetch(`${IRIS}/v2/burn/USDC/fees/${c.domain}/${STELLAR_DOMAIN}`, { signal: AbortSignal.timeout(8_000) });
  if (!r.ok) throw new Error("Circle did not answer with its fees.");
  const fees = (await r.json()) as { finalityThreshold: number; minimumFee: number }[];
  return fees.find((f) => f.finalityThreshold === 1000)?.minimumFee ?? 0;
}

type Attested = { message: Hex; attestation: Hex };
/** Circle's signed message for a burn, or null while it is not signed yet. */
export async function attestation(domain: number, tx: string): Promise<Attested | null> {
  const r = await fetch(`${IRIS}/v2/messages/${domain}?transactionHash=${tx}`, { signal: AbortSignal.timeout(8_000) });
  if (!r.ok) return null;
  const j = (await r.json()) as { messages?: { message: Hex; attestation: Hex | "PENDING"; status: string }[] };
  const m = j.messages?.[0];
  return m && m.status === "complete" && m.attestation && m.attestation !== "PENDING" ? { message: m.message, attestation: m.attestation } : null;
}
/** The nonce is bytes 12..44 of a CCTP v2 message. */
export const nonceOf = (message: Hex) => message.slice(2 + 24, 2 + 88);

/** Requests for different invoices share one EVM key, so a send can lose the race for a nonce. Take the next one. */
export async function sendRetrying(send: () => Promise<Hex>): Promise<Hex> {
  for (let i = 0; ; i++) {
    try {
      return await send();
    } catch (e) {
      if (i >= 3 || !/nonce|underpriced|already known/i.test(e instanceof Error ? e.message : String(e))) throw e;
      await sleep(700 + 900 * i);
    }
  }
}

/** Step 1: send what is waiting at the deposit address to Circle. */
async function flush(c: SourceChain, account: string, id: number, refundTo: Hex) {
  const pub = reader(c);
  const depot = await depositAddress(c, account, id, refundTo);
  const balance = await pub.readContract({ address: c.usdc, abi: erc20Abi, functionName: "balanceOf", args: [depot] });
  if (balance < MIN_DEPOSIT) return;
  const factory = NET.depot!.factory as Hex;
  const [capX100, bps] = await Promise.all([
    pub.readContract({ address: factory, abi: FACTORY_ABI, functionName: "maxFeeBpsX100" }),
    fastFeeBps(c),
  ]);
  const fee = (balance * BigInt(Math.ceil(bps * 100))) / 1_000_000n + 1n;
  const fast = fee <= (balance * capX100) / 1_000_000n;
  const { account: signer, wallet } = hostedEvm(c);
  const call = {
    address: factory,
    abi: FACTORY_ABI,
    functionName: "flush",
    args: [contractBytes32(account), BigInt(id), refundTo, fast ? fee : 0n, fast ? 1000 : 2000],
  } as const;
  try {
    await pub.simulateContract({ ...call, account: signer }); // don't pay for a call another request already made
  } catch (e) {
    const left = await pub.readContract({ address: c.usdc, abi: erc20Abi, functionName: "balanceOf", args: [depot] });
    if (left < MIN_DEPOSIT) return; // it did, a moment ago
    throw e;
  }
  const hash = await sendRetrying(() => wallet.writeContract(call));
  await pub.waitForTransactionReceipt({ hash, timeout: 25_000 });
}

/** Step 2: everything already sent from this invoice's deposit addresses, settled on Stellar once Circle has signed. */
async function settleMoves(c: SourceChain, account: string, id: number, seconds: number, waiting: string[]): Promise<Move[]> {
  const logs = await recentLogs(c, seconds, (range) =>
    reader(c).getContractEvents({
      address: NET.depot!.factory as Hex,
      abi: FACTORY_ABI,
      eventName: "DepotFlushed",
      args: { landfall: contractBytes32(account), invoiceId: BigInt(id) },
      ...range,
    }),
  );
  return Promise.all(
    logs.map(async (l): Promise<Move> => {
      const move = { chain: c.name, amount: String(l.args.amount), moveTx: l.transactionHash, moveUrl: `${c.explorer}/tx/${l.transactionHash}` };
      const m = await attestation(c.domain, l.transactionHash);
      if (!m) return { ...move, stage: "moving" };
      const used = () => view(NET.cctp.messageTransmitter, "is_nonce_used", bytes(nonceOf(m.message)));
      if (await used()) return { ...move, stage: "paid" };
      try {
        const paidTx = await invokeAnyone(`${account}:${id}`, account, "settle_cctp", bytes(m.message), bytes(m.attestation));
        return { ...move, stage: "paid", paidTx };
      } catch (e) {
        if (await used()) return { ...move, stage: "paid" }; // another request settled it first
        waiting.push(short(e));
        return { ...move, stage: "approved" };
      }
    }),
  );
}

const cursorLedger = (cursor: string) => Number(BigInt(cursor.split("-")[0]) >> 32n);

/** Events of the last `seconds` matching any of `topics` (at most 25), on one contract or on any, oldest first. */
export async function recentEvents(contract: string | null, topics: string[][], seconds: number) {
  // Stellar's RPC takes 5 filters of 5 topic lists each.
  const filters = [];
  for (let i = 0; i < topics.length; i += 5) {
    filters.push({ type: "contract" as const, ...(contract ? { contractIds: [contract] } : {}), topics: topics.slice(i, i + 5) });
  }
  const latest = (await rpc.getLatestLedger()).sequence;
  let res = await rpc.getEvents({ startLedger: Math.max(1, latest - Math.ceil(seconds / LEDGER_SECONDS)), filters, limit: 100 });
  const out = [...res.events];
  for (let page = 0; page < 30; page++) {
    if (res.events.length < 100 && cursorLedger(res.cursor) >= res.latestLedger) return out;
    res = await rpc.getEvents({ cursor: res.cursor, filters, limit: 100 });
    out.push(...res.events);
  }
  console.error(`recentEvents: more than ${out.length} events in ${seconds} s; the newest were not read`);
  return out;
}
export const symbol = (s: string) => xdr.ScVal.scvSymbol(s).toXDR("base64");

/** Direct Stellar transfers to this invoice's own address, credited once each. */
async function creditTransfers(account: string, id: number, seconds: number, waiting: string[]) {
  const events = await recentEvents(NET.usdc, [[symbol("transfer"), "*", address(account).toXDR("base64"), "*"]], seconds);
  const mine = events
    .map((ev) => ({ id: ev.id, v: scValToNative(ev.value) }))
    .filter(({ v }) => v && typeof v === "object" && v.to_muxed_id !== undefined && String(v.to_muxed_id) === String(id));
  if (!mine.length) return;
  const operator = hostedKeypair().publicKey();
  if (String(await view(account, "operator")) !== operator) return; // the owner credits these themselves
  for (const t of mine) {
    // The same reference services/relayer uses, so the two can never credit one transfer twice.
    const reference = createHash("sha256").update(t.id).digest("hex");
    if (await view(account, "is_attributed", bytes(reference))) continue;
    try {
      await invokeOperator(account, "attribute", address(operator), u64(id), i128(BigInt(t.v.amount)), bytes(reference));
    } catch (e) {
      waiting.push(short(e));
    }
  }
}

/** Overpayments the business sent back: complete them on the payer's chain. */
async function returnRefunds(account: string, id: number, seconds: number, waiting: string[]): Promise<Refund[]> {
  const events = await recentEvents(account, [[symbol("surplus_refunded"), u64(id).toXDR("base64")]], seconds);
  const out: Refund[] = [];
  for (const ev of events) {
    const v = scValToNative(ev.value);
    const c = CHAINS.find((x) => v.domain != null && x.domain === Number(v.domain));
    if (!c) continue; // refunded on Stellar, or to a chain this service doesn't work on
    const r = { chain: c.name, amount: String(v.amount), startTx: ev.txHash };
    const m = await attestation(STELLAR_DOMAIN, ev.txHash);
    if (!m) {
      out.push({ ...r, stage: "moving" });
      continue;
    }
    const pub = reader(c);
    const used = async () =>
      (await pub.readContract({ address: c.transmitter, abi: TRANSMITTER_ABI, functionName: "usedNonces", args: [`0x${nonceOf(m.message)}`] })) !== 0n;
    if (await used()) {
      out.push({ ...r, stage: "returned" });
      continue;
    }
    try {
      const { account: signer, wallet } = hostedEvm(c);
      const call = { address: c.transmitter, abi: TRANSMITTER_ABI, functionName: "receiveMessage", args: [m.message, m.attestation] } as const;
      await pub.simulateContract({ ...call, account: signer });
      const hash = await sendRetrying(() => wallet.writeContract(call));
      await pub.waitForTransactionReceipt({ hash, timeout: 25_000 });
      out.push({ ...r, stage: "returned", arrivedTx: hash, arrivedUrl: `${c.explorer}/tx/${hash}` });
    } catch (e) {
      const done = await used();
      if (!done) waiting.push(short(e));
      out.push({ ...r, stage: done ? "returned" : "moving" });
    }
  }
  return out;
}

/** Sees one payment through on the server, so it finishes even if the page that started it is closed. */
export async function seeThrough(account: string, id: number, refundTo: Hex, seconds: number) {
  const until = Date.now() + seconds * 1000;
  while (Date.now() < until) {
    // The open page usually does the work. This only looks now and then, and does what is left.
    await new Promise((done) => setTimeout(done, 15_000));
    try {
      const p = await advance(account, id, refundTo);
      if (p.moves.length && p.moves.every((m) => m.stage === "paid")) return;
    } catch (e) {
      console.error("see through", short(e));
    }
  }
}

/** One step for one invoice. `refundTo` picks which of its deposit addresses to look at. */
export async function advance(account: string, id: number, refundTo: Hex = zeroAddress): Promise<Progress> {
  const seconds = windowFor(await readInvoice(account, id)); // throws "Contract, #1" for an invoice that doesn't exist
  const waiting: string[] = [];
  const attempt = async <T>(what: Promise<T>, fallback: T): Promise<T> => {
    try {
      return await what;
    } catch (e) {
      waiting.push(short(e));
      return fallback;
    }
  };
  // Each network uses its own key, and each chain is worked on in order, so nothing here races itself.
  const evm = async () => {
    const perChain = await Promise.all(
      CHAINS.map(async (c) => {
        await attempt(flush(c, account, id, refundTo), undefined);
        return attempt(settleMoves(c, account, id, seconds, waiting), [] as Move[]);
      }),
    );
    return { moves: perChain.flat(), refunds: await attempt(returnRefunds(account, id, seconds, waiting), [] as Refund[]) };
  };
  const [{ moves, refunds }] = await Promise.all([evm(), attempt(creditTransfers(account, id, seconds, waiting), undefined)]);
  const inv = await readInvoice(account, id);
  return {
    status: inv.status,
    amount: String(inv.amount),
    received: String(inv.received),
    surplus: String(inv.surplus),
    refunded: String(inv.refunded),
    moves,
    refunds,
    waiting,
  };
}
