/**
 * Landfall relayer: one loop, three jobs, all idempotent. Every job is something anyone may do;
 * the contracts check everything themselves. Network: LANDFALL_NETWORK=testnet|mainnet.
 *
 * 1. Deposit addresses (every EVM chain with a DepotFactory). Watch USDC transfers into invoice
 *    deposit addresses and flush them: the depot burns its whole balance through CCTP to Landfall.
 * 2. CCTP inbound (every EVM chain). Watch DepositForBurn events whose mintRecipient is Landfall and
 *    whose destination is Stellar (27). Wait for Circle's attestation, then call settle_cctp.
 * 3. W-address attribution (Stellar). Watch USDC transfers to Landfall that carry to_muxed_id
 *    (a CAP-84 W address) and credit each one with attribute(), reference = sha256(event id).
 *
 * With WEBHOOK_URL set it also tells the merchant's server about every payment and refund (webhooks.ts).
 *
 * Usage: npm run relayer            (loops)
 *        npm run relayer -- --once  (one pass, for tests and cron)
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Account, Address, Contract, TransactionBuilder, nativeToScVal, scValToNative, xdr } from "@stellar/stellar-sdk/base";
import { Api, Server } from "@stellar/stellar-sdk/rpc";
import { createPublicClient, erc20Abi, http, parseAbi, type Hex, type PublicClient } from "viem";
import { NET, type EvmChain } from "./config.js";
import { evmClients, stellarInvoke, strkeyToBytes32, waitForAttestation } from "./lib.js";
import { DEPOT_CHAINS, DEPOT_FACTORY, FACTORY_ABI, ZERO, depotAddress } from "./depot.js";
import { WEBHOOK_URL, notifyPass } from "./webhooks.js";

const ONCE = process.argv.includes("--once");
const POLL_MS = Number(process.env.RELAYER_POLL_MS ?? 10_000);
const STATE_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", ".state");
/** A LANDFALL_CONTRACT override (such as a rehearsal deployment) keeps its own progress. */
const STATE_TAG = process.env.LANDFALL_CONTRACT ? `-${process.env.LANDFALL_CONTRACT.slice(0, 8)}` : "";
const STATE_FILE = join(STATE_DIR, `relayer-${NET.name}${STATE_TAG}.json`);
const LANDFALL_B32 = strkeyToBytes32(NET.stellar.landfall).toLowerCase();
/** Block times differ and change (Base went from 2 seconds to 0.2), so every window here is in seconds. */
const HOUR = 3_600;
/** After a long stop, don't crawl through weeks of blocks: go back this far at most. */
const MAX_CATCHUP = Number(process.env.RELAYER_MAX_CATCHUP_HOURS ?? 48) * HOUR;

/**
 * Public RPCs are load-balanced, and a node a few blocks behind can answer "no logs" for blocks it hasn't seen.
 * Re-reading the last two minutes every pass catches those; every job skips work it has already done.
 */
const RESCAN = 120;

const SAMPLE = 5_000n;
const pace = new Map<string, number>();
/** How many blocks this chain makes in `seconds`, measured on the chain itself. */
async function blocksIn(c: EvmChain, seconds: number): Promise<bigint> {
  let perBlock = pace.get(c.key);
  if (!perBlock) {
    const head = await pub(c).getBlock();
    const past = await pub(c).getBlock({ blockNumber: head.number - SAMPLE });
    perBlock = Number(head.timestamp - past.timestamp) / Number(SAMPLE);
    pace.set(c.key, perBlock);
  }
  return BigInt(Math.ceil(seconds / perBlock));
}

/** Where to start scanning a chain: a little before the saved block, but never further back than MAX_CATCHUP. */
async function startBlock(c: EvmChain, saved: string | undefined, head: bigint, label: string): Promise<bigint> {
  if (!saved) return head - (await blocksIn(c, HOUR));
  const next = BigInt(saved) + 1n - (await blocksIn(c, RESCAN));
  const furthest = head - (await blocksIn(c, MAX_CATCHUP));
  if (next < furthest) {
    log(`${label}: stopped for longer than ${MAX_CATCHUP / HOUR} hours; blocks ${next} to ${furthest} are NOT checked (set RELAYER_MAX_CATCHUP_HOURS to go further)`);
    return furthest;
  }
  if (head - next > (await blocksIn(c, HOUR / 4))) log(`${label}: catching up on ${head - next} blocks`);
  return next;
}

type State = {
  /** Last scanned block per EVM chain key, for each job. */
  cctpBlock: Record<string, string>;
  depotBlock: Record<string, string>;
  stellarLedger: number | null;
  stellarCursor: string | null;
  /** The last contract event the merchant's server accepted. */
  webhookCursor: string | null;
  done: Record<string, string>; // key → outcome
};

function loadState(): State {
  const empty: State = { cctpBlock: {}, depotBlock: {}, stellarLedger: null, stellarCursor: null, webhookCursor: null, done: {} };
  if (existsSync(STATE_FILE)) return { ...empty, ...JSON.parse(readFileSync(STATE_FILE, "utf8")) };
  // Carry over the single-chain testnet state from before multi-chain support.
  const legacy = join(STATE_DIR, "relayer.json");
  if (NET.name === "testnet" && !STATE_TAG && existsSync(legacy)) {
    const o = JSON.parse(readFileSync(legacy, "utf8"));
    return {
      ...empty,
      cctpBlock: o.baseBlock ? { "base-sepolia": o.baseBlock } : {},
      depotBlock: o.depotBlock ? { "base-sepolia": o.depotBlock } : {},
      stellarLedger: o.stellarLedger ?? null,
      stellarCursor: o.stellarCursor ?? null,
      done: o.done ?? {},
    };
  }
  return empty;
}
function saveState(s: State) {
  mkdirSync(STATE_DIR, { recursive: true });
  writeFileSync(STATE_FILE, JSON.stringify(s, null, 2));
}

const log = (...a: unknown[]) => console.log(new Date().toISOString().slice(11, 19), ...a);

// ---------- Stellar reads (simulation, no signing) ----------
const rpc = new Server(NET.stellar.rpc);
const reader = new Account(NET.stellar.operatorAddress, "0");
async function view(method: string, ...args: xdr.ScVal[]) {
  return viewOn(NET.stellar.landfall, method, ...args);
}
async function viewOn(contractId: string, method: string, ...args: xdr.ScVal[]) {
  const tx = new TransactionBuilder(reader, { fee: "100", networkPassphrase: NET.stellar.passphrase })
    .addOperation(new Contract(contractId).call(method, ...args))
    .setTimeout(30)
    .build();
  const sim = await rpc.simulateTransaction(tx);
  if (Api.isSimulationError(sim)) throw new Error(sim.error);
  return scValToNative(sim.result!.retval);
}
const bytesVal = (hex: string) => xdr.ScVal.scvBytes(Buffer.from(hex, "hex"));
const u64 = (n: bigint | string) => nativeToScVal(BigInt(n), { type: "u64" });

function cliError(e: unknown): string {
  const err = e as { stderr?: string; message?: string };
  const s = (err.stderr || err.message || String(e)).toString();
  const m = s.match(/Error\(Contract, #(\d+)\)/);
  return m ? `contract error #${m[1]}` : s.split("\n").find((l) => l.includes("error")) ?? s.slice(0, 200);
}

// ---------- per-EVM-chain clients ----------
const clients = new Map<string, PublicClient>();
function pub(c: EvmChain): PublicClient {
  if (!clients.has(c.key)) clients.set(c.key, createPublicClient({ chain: c.chain, transport: http(c.rpc) }) as PublicClient);
  return clients.get(c.key)!;
}

async function irisFastFeeBps(c: EvmChain): Promise<number> {
  const fees = (await (await fetch(`${NET.iris}/v2/burn/USDC/fees/${c.domain}/${NET.stellar.domain}`)).json()) as {
    finalityThreshold: number;
    minimumFee: number;
  }[];
  return fees.find((f) => f.finalityThreshold === 1000)?.minimumFee ?? 0;
}

// ---------- Job 1: flush deposit addresses ----------
const TRANSFER = parseAbi(["event Transfer(address indexed from, address indexed to, uint256 value)"])[0];

async function liveInvoiceIds(): Promise<bigint[]> {
  const next = BigInt(await view("next_id"));
  const ids: bigint[] = [];
  for (let i = next - 1n; i >= 1n && ids.length < 200; i--) {
    try {
      const inv = await view("invoice", u64(i));
      const st = Array.isArray(inv.status) ? inv.status[0] : inv.status;
      if (st !== "Void") ids.push(i); // payments to Paid invoices still flush, as refundable surplus
    } catch {
      /* missing */
    }
  }
  return ids;
}

async function depotPass(c: EvmChain, state: State, ids: bigint[]) {
  if (!DEPOT_FACTORY || !DEPOT_CHAINS.has(c.key)) return;
  const factory = DEPOT_FACTORY;
  const client = pub(c);
  const head = await client.getBlockNumber();
  let from = await startBlock(c, state.depotBlock[c.key], head, `depot ${c.name}`);
  const noRefund = new Map(ids.map((id) => [depotAddress(factory, id, ZERO).toLowerCase(), id]));
  /** A sender's deposit address for each invoice. The same senders come back again and again. */
  const bySender = new Map<string, Map<string, bigint>>();
  while (from <= head) {
    const pending = new Map<string, { id: bigint; refundTo: Hex }>();
    const to = from + c.logRange < head ? from + c.logRange : head;
    const logs = await client.getLogs({ address: c.usdc, event: TRANSFER, fromBlock: from, toBlock: to });
    for (const l of logs) {
      const dest = l.args.to!.toLowerCase();
      const sender = l.args.from! as Hex;
      if (noRefund.has(dest)) pending.set(dest, { id: noRefund.get(dest)!, refundTo: ZERO });
      else {
        let theirs = bySender.get(sender);
        if (!theirs) bySender.set(sender, (theirs = new Map(ids.map((id) => [depotAddress(factory, id, sender).toLowerCase(), id]))));
        const id = theirs.get(dest);
        if (id) pending.set(dest, { id, refundTo: sender });
      }
    }
    if (!(await flushAll(c, state, pending))) return; // keep the place; retried next pass
    state.depotBlock[c.key] = to.toString();
    saveState(state);
    from = to + 1n;
  }
}

/** Flush each deposit address that still holds money. False if one failed. */
async function flushAll(c: EvmChain, state: State, pending: Map<string, { id: bigint; refundTo: Hex }>): Promise<boolean> {
  const client = pub(c);
  const factory = DEPOT_FACTORY!;
  for (const [addr, { id, refundTo }] of pending) {
    const bal = await client.readContract({ address: c.usdc, abi: erc20Abi, functionName: "balanceOf", args: [addr as Hex] });
    if (bal === 0n) continue; // already flushed (by us or anyone)
    log(`[${c.name}] deposit ${Number(bal) / 1e6} USDC at ${addr} → invoice #${id}${refundTo === ZERO ? "" : ` (refund ${refundTo})`}`);
    try {
      const { wallet } = evmClients(c);
      const capX100 = await client.readContract({ address: factory, abi: FACTORY_ABI, functionName: "maxFeeBpsX100" });
      const bps = await irisFastFeeBps(c);
      const want = (bal * BigInt(Math.ceil(bps * 100))) / 1_000_000n + 1n;
      const cap = (bal * capX100) / 1_000_000n;
      const fast = want <= cap;
      const hash = await wallet.writeContract({
        address: factory,
        abi: FACTORY_ABI,
        functionName: "flush",
        args: [id, refundTo, fast ? want : 0n, fast ? 1000 : 2000],
      });
      await client.waitForTransactionReceipt({ hash });
      state.done[`depot:${c.key}:${hash}`] = `flushed #${id}`;
      log(`  flushed (${fast ? "fast" : "standard"}) ${c.explorer}/tx/${hash}`);
    } catch (e) {
      log(`  flush failed, will retry: ${e instanceof Error ? e.message.split("\n")[0] : e}`);
      return false;
    }
  }
  return true;
}

// ---------- Job 2: CCTP inbound ----------
const DEPOSIT_FOR_BURN = parseAbi([
  "event DepositForBurn(address indexed burnToken, uint256 amount, address indexed depositor, bytes32 mintRecipient, uint32 destinationDomain, bytes32 destinationTokenMessenger, bytes32 destinationCaller, uint256 maxFee, uint32 indexed minFinalityThreshold, bytes hookData)",
])[0];

async function cctpPass(c: EvmChain, state: State) {
  const client = pub(c);
  const head = await client.getBlockNumber();
  let from = await startBlock(c, state.cctpBlock[c.key], head, `cctp ${c.name}`);
  while (from <= head) {
    const to = from + c.logRange < head ? from + c.logRange : head;
    const logs = await client.getLogs({ address: c.tokenMessenger, event: DEPOSIT_FOR_BURN, fromBlock: from, toBlock: to });
    for (const l of logs) {
      const a = l.args;
      if (a.destinationDomain !== NET.stellar.domain || a.mintRecipient?.toLowerCase() !== LANDFALL_B32) continue;
      // Keys from before multi-chain support had no chain prefix (Base Sepolia only).
      const key = `cctp:${c.key}:${l.transactionHash}`;
      if (state.done[key] || (c.key === "base-sepolia" && state.done[`cctp:${l.transactionHash}`])) continue;
      log(`[${c.name}] CCTP burn ${l.transactionHash} · ${Number(a.amount) / 1e6} USDC from ${a.depositor}`);
      try {
        const m = await waitForAttestation(c.domain, l.transactionHash!, 20 * 60_000);
        // CCTP v2 header: nonce is bytes 12..44. If Circle's transmitter has seen it, it's settled.
        const nonce = m.message.slice(2 + 24, 2 + 88);
        if (await viewOn(NET.stellar.transmitter, "is_nonce_used", bytesVal(nonce))) {
          state.done[key] = "already settled (nonce used)";
          log("  already settled (nonce used on Stellar)");
          saveState(state);
          continue;
        }
        const out = stellarInvoke(NET.stellar.submitter, "settle_cctp", ["--message", m.message.slice(2), "--attestation", m.attestation.slice(2)]);
        state.done[key] = `settled → invoice ${out}`;
        log(`  settled → invoice ${out}`);
      } catch (e) {
        log(`  will retry: ${cliError(e)}`);
        return; // keep cctpBlock before this burn; retried next pass
      }
      saveState(state);
    }
    state.cctpBlock[c.key] = to.toString();
    saveState(state);
    from = to + 1n;
  }
}

// ---------- Job 3: W-address transfers on Stellar ----------
const TRANSFER_TOPICS = [
  [xdr.ScVal.scvSymbol("transfer").toXDR("base64"), "*", new Address(NET.stellar.landfall).toScVal().toXDR("base64"), "*"],
];

async function wPass(state: State) {
  const filters = [{ type: "contract" as const, contractIds: [NET.stellar.usdcSac], topics: TRANSFER_TOPICS }];
  let res!: Api.GetEventsResponse;
  let resumed = false;
  if (state.stellarCursor) {
    try {
      res = await rpc.getEvents({ cursor: state.stellarCursor, filters, limit: 100 });
      resumed = true;
    } catch (e) {
      // RPC keeps about 7 days of events and rejects an older cursor, naming the range it still has.
      // Only that error drops our place: a rate limit or outage must not, or transfers could be skipped.
      const why = (e as { message?: string })?.message ?? String(e);
      const oldest = why.match(/ledger range: (\d+)/)?.[1];
      if (!oldest) throw new Error(why.split("\n")[0]);
      log(`w: saved cursor has expired; re-reading everything the RPC still has, from ledger ${oldest}`);
      state.stellarCursor = null;
      state.stellarLedger = Number(oldest) + 100; // the window moves while we read
    }
  }
  if (!resumed) {
    const start = state.stellarLedger ?? (await rpc.getLatestLedger()).sequence - 500;
    res = await rpc.getEvents({ startLedger: start, filters, limit: 100 });
  }
  for (let page = 0; page < 20; page++) {
    for (const ev of res.events) {
      const key = `w:${ev.id}`;
      if (state.done[key]) continue;
      const data = scValToNative(ev.value);
      if (typeof data !== "object" || data === null || data.to_muxed_id === undefined) continue; // not a W transfer
      const invoice = BigInt(data.to_muxed_id);
      const amount = BigInt(data.amount);
      const ref = createHash("sha256").update(ev.id).digest("hex");
      log(`W transfer ${ev.txHash.slice(0, 10)}… · ${Number(amount) / 1e7} USDC → invoice #${invoice}`);
      // Legacy manual attributions used the raw tx hash as reference; treat either as done.
      const [byRef, byTx] = await Promise.all([view("is_attributed", bytesVal(ref)), view("is_attributed", bytesVal(ev.txHash))]);
      if (byRef || byTx) {
        state.done[key] = "already attributed";
        log("  already attributed");
        saveState(state);
        continue;
      }
      try {
        stellarInvoke(NET.stellar.operator, "attribute", [
          "--by",
          NET.stellar.operatorAddress,
          "--id",
          invoice.toString(),
          "--amount",
          amount.toString(),
          "--reference",
          ref,
        ]);
        state.done[key] = `attributed to #${invoice}`;
        log(`  attributed to invoice #${invoice}`);
      } catch (e) {
        const why = cliError(e);
        // #1 unknown invoice, #4 already used, #5 not unassigned: leave it for the Desk's exceptions queue.
        if (/#1\b|#5\b|#4\b/.test(why)) {
          state.done[key] = `left unassigned (${why})`;
          log(`  left unassigned: ${why}`);
        } else {
          log(`  will retry: ${why}`);
          return;
        }
      }
      saveState(state);
    }
    state.stellarCursor = res.cursor;
    saveState(state);
    const cursorLedger = Number(BigInt(res.cursor.split("-")[0]) >> 32n);
    if (res.events.length < 100 && cursorLedger >= res.latestLedger) break;
    res = await rpc.getEvents({ cursor: res.cursor, filters, limit: 100 });
  }
}

// ---------- loop ----------
const state = loadState();
if (process.env.RELAYER_BASE_FROM && !state.cctpBlock[NET.base.key]) state.cctpBlock[NET.base.key] = String(BigInt(process.env.RELAYER_BASE_FROM) - 1n);
if (process.env.RELAYER_STELLAR_FROM && !state.stellarCursor) state.stellarLedger = Number(process.env.RELAYER_STELLAR_FROM);
const chains = (process.env.RELAYER_CHAINS?.split(",") ?? NET.evm.map((c) => c.key)).map((k) => NET.evm.find((c) => c.key === k)!).filter(Boolean);
log(
  `Landfall relayer · ${NET.name} · contract ${NET.stellar.landfall} · EVM ${chains.map((c) => c.name).join(", ")}` +
    ` · deposit addresses on ${[...DEPOT_CHAINS].join(", ") || "none"} · ${ONCE ? "single pass" : `polling every ${POLL_MS / 1000}s`}`,
);

/** Notifications have their own loop, so a slow or broken merchant server never holds up payments. */
async function webhooks() {
  if (!WEBHOOK_URL) return;
  do {
    try {
      await notifyPass(rpc, {
        contract: NET.stellar.landfall,
        network: NET.name,
        cursor: state.webhookCursor,
        log,
        save: (c) => {
          state.webhookCursor = c;
          saveState(state);
        },
      });
    } catch (e) {
      log(`webhooks: will retry: ${e instanceof Error ? e.message.split("\n")[0] : e}`);
    }
    if (!ONCE) await new Promise((r) => setTimeout(r, POLL_MS));
  } while (!ONCE);
}
if (!ONCE) void webhooks();

for (;;) {
  let ids: bigint[] = [];
  try {
    if (DEPOT_FACTORY && chains.some((c) => DEPOT_CHAINS.has(c.key))) ids = await liveInvoiceIds();
  } catch (e) {
    log(`invoice list error: ${e instanceof Error ? e.message : e}`);
  }
  const jobs: [string, () => Promise<void>][] = [
    // flush first on each chain, so the resulting burn is settled in the same pass
    ...chains.flatMap((c) => [
      [`depot ${c.name}`, () => depotPass(c, state, ids)] as [string, () => Promise<void>],
      [`cctp ${c.name}`, () => cctpPass(c, state)] as [string, () => Promise<void>],
    ]),
    ["w", () => wPass(state)],
  ];
  for (const [name, job] of jobs) {
    try {
      await job();
    } catch (e) {
      log(`${name} pass error: ${e instanceof Error ? e.message.split("\n")[0] : e}`);
    }
  }
  if (ONCE) {
    await webhooks();
    break;
  }
  await new Promise((r) => setTimeout(r, POLL_MS));
}
