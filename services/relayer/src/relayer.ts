/**
 * Landfall relayer: one loop, two jobs, both idempotent.
 *
 * 1. CCTP inbound. Watch Base Sepolia for DepositForBurn events whose mintRecipient is Landfall
 *    and whose destination is Stellar (27). Wait for Circle's attestation, then call
 *    settle_cctp. Anyone may do this; the contract checks everything itself.
 * 2. W-address attribution. Watch Stellar for USDC transfers to Landfall that carry
 *    to_muxed_id (a CAP-84 W address). Credit each one to that invoice with attribute(), using
 *    reference = sha256(event id). Each reference can be used only once, on-chain.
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
import { createPublicClient, erc20Abi, http, parseAbi, type Hex } from "viem";
import { baseSepolia } from "viem/chains";
import { TESTNET } from "./config.js";
import { baseClients, stellarInvoke, strkeyToBytes32, waitForAttestation } from "./lib.js";
import { DEPOT_FACTORY, FACTORY_ABI, ZERO, depotAddress } from "./depot.js";

const ONCE = process.argv.includes("--once");
const POLL_MS = Number(process.env.RELAYER_POLL_MS ?? 10_000);
const STATE_FILE = join(dirname(fileURLToPath(import.meta.url)), "..", ".state", "relayer.json");
const LANDFALL_B32 = strkeyToBytes32(TESTNET.stellar.landfall).toLowerCase();
const OWNER = process.env.LANDFALL_OPERATOR_ADDRESS ?? "GDBPIZC56HO7UHI3JPSGREXGVRADC4RRBWEO7AJ4C2V6VJK2ARYNBXVW";
const USDC_SAC = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";

type State = {
  baseBlock: string | null;
  depotBlock?: string | null;
  stellarLedger: number | null;
  stellarCursor: string | null;
  done: Record<string, string>; // key → outcome
};

function loadState(): State {
  if (existsSync(STATE_FILE)) return JSON.parse(readFileSync(STATE_FILE, "utf8"));
  return { baseBlock: null, stellarLedger: null, stellarCursor: null, done: {} };
}
function saveState(s: State) {
  mkdirSync(dirname(STATE_FILE), { recursive: true });
  writeFileSync(STATE_FILE, JSON.stringify(s, null, 2));
}

const log = (...a: unknown[]) => console.log(new Date().toISOString().slice(11, 19), ...a);

// ---------- Stellar reads (simulation, no signing) ----------
const rpc = new Server(TESTNET.stellar.rpc);
const reader = new Account(OWNER, "0");
const TRANSMITTER = "CBJ6MTCKKZG73PMDZCJMSFRD7DQEMI4FKDH7CGDSV4W6FHCRBCQAVVJY";
async function view(method: string, ...args: xdr.ScVal[]) {
  return viewOn(TESTNET.stellar.landfall, method, ...args);
}
async function viewOn(contractId: string, method: string, ...args: xdr.ScVal[]) {
  const tx = new TransactionBuilder(reader, { fee: "100", networkPassphrase: TESTNET.stellar.passphrase })
    .addOperation(new Contract(contractId).call(method, ...args))
    .setTimeout(30)
    .build();
  const sim = await rpc.simulateTransaction(tx);
  if (Api.isSimulationError(sim)) throw new Error(sim.error);
  return scValToNative(sim.result!.retval);
}
const bytesVal = (hex: string) => xdr.ScVal.scvBytes(Buffer.from(hex, "hex"));

function cliError(e: unknown): string {
  const err = e as { stderr?: string; message?: string };
  const s = (err.stderr || err.message || String(e)).toString();
  const m = s.match(/Error\(Contract, #(\d+)\)/);
  return m ? `contract error #${m[1]}` : s.split("\n").find((l) => l.includes("error")) ?? s.slice(0, 200);
}

// ---------- Job 1: CCTP inbound from Base Sepolia ----------
const base = createPublicClient({ chain: baseSepolia, transport: http(TESTNET.base.rpc) });
const DEPOSIT_FOR_BURN = parseAbi([
  "event DepositForBurn(address indexed burnToken, uint256 amount, address indexed depositor, bytes32 mintRecipient, uint32 destinationDomain, bytes32 destinationTokenMessenger, bytes32 destinationCaller, uint256 maxFee, uint32 indexed minFinalityThreshold, bytes hookData)",
])[0];

async function cctpPass(state: State) {
  const head = await base.getBlockNumber();
  let from = state.baseBlock ? BigInt(state.baseBlock) + 1n : head - 1500n;
  while (from <= head) {
    const to = from + 199n < head ? from + 199n : head; // public RPC caps getLogs at 200 blocks
    const logs = await base.getLogs({
      address: TESTNET.base.tokenMessenger as Hex,
      event: DEPOSIT_FOR_BURN,
      fromBlock: from,
      toBlock: to,
    });
    for (const l of logs) {
      const a = l.args;
      if (a.destinationDomain !== TESTNET.stellar.domain || a.mintRecipient?.toLowerCase() !== LANDFALL_B32) continue;
      const key = `cctp:${l.transactionHash}`;
      if (state.done[key]) continue;
      log(`CCTP burn ${l.transactionHash} · ${Number(a.amount) / 1e6} USDC from ${a.depositor}`);
      try {
        const m = await waitForAttestation(TESTNET.base.domain, l.transactionHash!, 20 * 60_000);
        // CCTP v2 header: nonce is bytes 12..44. If Circle's transmitter has seen it, it's settled.
        const nonce = m.message.slice(2 + 24, 2 + 88);
        if (await viewOn(TRANSMITTER, "is_nonce_used", bytesVal(nonce))) {
          state.done[key] = "already settled (nonce used)";
          log("  already settled (nonce used on Stellar)");
          saveState(state);
          continue;
        }
        const out = stellarInvoke(TESTNET.stellar.submitter, "settle_cctp", [
          "--message",
          m.message.slice(2),
          "--attestation",
          m.attestation.slice(2),
        ]);
        state.done[key] = `settled → invoice ${out}`;
        log(`  settled → invoice ${out}`);
      } catch (e) {
        const why = cliError(e);
        log(`  will retry: ${why}`);
        return; // keep baseBlock before this burn; retried next pass
      }
      saveState(state);
    }
    state.baseBlock = to.toString();
    saveState(state);
    from = to + 1n;
  }
}

// ---------- Job 2: W-address transfers on Stellar ----------
const TRANSFER_TOPICS = [
  [
    xdr.ScVal.scvSymbol("transfer").toXDR("base64"),
    "*",
    new Address(TESTNET.stellar.landfall).toScVal().toXDR("base64"),
    "*",
  ],
];

async function wPass(state: State) {
  const filters = [{ type: "contract" as const, contractIds: [USDC_SAC], topics: TRANSFER_TOPICS }];
  let res: Api.GetEventsResponse;
  if (state.stellarCursor) {
    res = await rpc.getEvents({ cursor: state.stellarCursor, filters, limit: 100 });
  } else {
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
      const [byRef, byTx] = await Promise.all([
        view("is_attributed", bytesVal(ref)),
        view("is_attributed", bytesVal(ev.txHash)),
      ]);
      if (byRef || byTx) {
        state.done[key] = "already attributed";
        log("  already attributed");
        saveState(state);
        continue;
      }
      try {
        stellarInvoke(TESTNET.stellar.operator, "attribute", [
          "--by",
          OWNER,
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
        // #1 unknown invoice, #5 not unassigned: leave it for the Desk's exceptions queue.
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

// ---------- Job 3: flush Base deposit addresses ----------
const TRANSFER = parseAbi(["event Transfer(address indexed from, address indexed to, uint256 value)"])[0];

async function liveInvoiceIds(): Promise<bigint[]> {
  const next = BigInt(await view("next_id"));
  const ids: bigint[] = [];
  for (let i = next - 1n; i >= 1n && ids.length < 200; i--) {
    try {
      const inv = await view("invoice", nativeToScVal(i, { type: "u64" }));
      const st = Array.isArray(inv.status) ? inv.status[0] : inv.status;
      if (st !== "Void") ids.push(i); // payments to Paid invoices still flush, as refundable surplus
    } catch {
      /* missing */
    }
  }
  return ids;
}

async function depotPass(state: State) {
  if (!DEPOT_FACTORY) return;
  const factory = DEPOT_FACTORY;
  const head = await base.getBlockNumber();
  let from = state.depotBlock ? BigInt(state.depotBlock) + 1n : head - 300n;
  if (from > head) return;
  const ids = await liveInvoiceIds();
  const noRefund = new Map(ids.map((id) => [depotAddress(factory, id, ZERO).toLowerCase(), id]));
  const pending = new Map<string, { id: bigint; refundTo: Hex }>();
  while (from <= head) {
    const to = from + 199n < head ? from + 199n : head;
    const logs = await base.getLogs({ address: TESTNET.base.usdc as Hex, event: TRANSFER, fromBlock: from, toBlock: to });
    for (const l of logs) {
      const dest = l.args.to!.toLowerCase();
      const sender = l.args.from! as Hex;
      if (noRefund.has(dest)) pending.set(dest, { id: noRefund.get(dest)!, refundTo: ZERO });
      else
        for (const id of ids)
          if (depotAddress(factory, id, sender).toLowerCase() === dest) pending.set(dest, { id, refundTo: sender });
    }
    from = to + 1n;
  }
  for (const [addr, { id, refundTo }] of pending) {
    const bal = await base.readContract({ address: TESTNET.base.usdc as Hex, abi: erc20Abi, functionName: "balanceOf", args: [addr as Hex] });
    if (bal === 0n) continue; // already flushed (by us or anyone)
    log(`Deposit ${Number(bal) / 1e6} USDC at ${addr} → invoice #${id}${refundTo === ZERO ? "" : ` (refund ${refundTo})`}`);
    try {
      const { wallet } = baseClients();
      const capX100 = await base.readContract({ address: factory, abi: FACTORY_ABI, functionName: "maxFeeBpsX100" });
      const fees = (await (await fetch(`${TESTNET.iris}/v2/burn/USDC/fees/${TESTNET.base.domain}/${TESTNET.stellar.domain}`)).json()) as {
        finalityThreshold: number;
        minimumFee: number;
      }[];
      const bps = fees.find((f) => f.finalityThreshold === 1000)?.minimumFee ?? 0;
      const want = (bal * BigInt(Math.ceil(bps * 100))) / 1_000_000n + 1n;
      const cap = (bal * capX100) / 1_000_000n;
      const fast = want <= cap;
      const hash = await wallet.writeContract({
        address: factory,
        abi: FACTORY_ABI,
        functionName: "flush",
        args: [id, refundTo, fast ? want : 0n, fast ? 1000 : 2000],
      });
      await base.waitForTransactionReceipt({ hash });
      state.done[`depot:${hash}`] = `flushed #${id}`;
      log(`  flushed (${fast ? "fast" : "standard"}) ${TESTNET.base.explorer}/tx/${hash}`);
    } catch (e) {
      log(`  flush failed, will retry: ${e instanceof Error ? e.message.split("\n")[0] : e}`);
      return; // keep depotBlock; retried next pass
    }
  }
  state.depotBlock = head.toString();
  saveState(state);
}

// ---------- loop ----------
const state = loadState();
if (process.env.RELAYER_BASE_FROM && !state.baseBlock) state.baseBlock = String(BigInt(process.env.RELAYER_BASE_FROM) - 1n);
if (process.env.RELAYER_STELLAR_FROM && !state.stellarCursor) state.stellarLedger = Number(process.env.RELAYER_STELLAR_FROM);
log(`Landfall relayer · contract ${TESTNET.stellar.landfall} · ${ONCE ? "single pass" : `polling every ${POLL_MS / 1000}s`}`);

for (;;) {
  for (const [name, job] of [
    ["depot", depotPass], // flush first, so the resulting burn is settled in the same pass
    ["cctp", cctpPass],
    ["w", wPass],
  ] as const) {
    try {
      await job(state);
    } catch (e) {
      log(`${name} pass error: ${e instanceof Error ? e.message : e}`);
    }
  }
  if (ONCE) break;
  await new Promise((r) => setTimeout(r, POLL_MS));
}
