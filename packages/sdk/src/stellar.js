/**
 * The part of the kit that talks to Stellar. Needs @stellar/stellar-sdk.
 * An `owner` is a Keypair: the business's own key, which should stay on your server.
 */
import { Account, Address, Asset, Contract, Keypair, Operation, StrKey, TransactionBuilder, nativeToScVal, scValToNative, xdr } from "@stellar/stellar-sdk";
import { Api, Server } from "@stellar/stellar-sdk/rpc";
import { NETWORKS, referenceFor } from "./index.js";
import { TOPICS, cursorLedger, invoiceEvent, ledgerRange } from "./events.js";

/** @typedef {import("./index.js").Network} Network */
/** @typedef {import("./events.js").InvoiceEvent} InvoiceEvent */

/** Reads need a source account; nothing is signed, so the all-zero one does. */
const READER = StrKey.encodeEd25519PublicKey(new Uint8Array(32));
/** @param {number} ms */
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** @type {Map<string, Server>} */
const servers = new Map();
/** @param {Network} network */
function server(network) {
  const s = servers.get(network) ?? new Server(NETWORKS[network].rpc);
  servers.set(network, s);
  return s;
}

/** @param {number | bigint} n */
const u64 = (n) => nativeToScVal(BigInt(n), { type: "u64" });
/** @param {bigint} n */
const i128 = (n) => nativeToScVal(n, { type: "i128" });
/** @param {string} a */
const addr = (a) => new Address(a).toScVal();

/** @param {Network} network @param {Account} source @param {string} contract @param {string} method @param {xdr.ScVal[]} args */
const build = (network, source, contract, method, args) =>
  new TransactionBuilder(source, { fee: "1000000", networkPassphrase: NETWORKS[network].passphrase })
    .addOperation(new Contract(contract).call(method, ...args))
    .setTimeout(60)
    .build();

/** @param {Network} network @param {string} contract @param {string} method @param {xdr.ScVal[]} args @returns {Promise<any>} */
async function read(network, contract, method, ...args) {
  const sim = await server(network).simulateTransaction(build(network, new Account(READER, "0"), contract, method, args));
  if (Api.isSimulationError(sim)) throw new Error(sim.error.split("\n")[0]);
  return sim.result && scValToNative(sim.result.retval);
}

/** Sign, send and wait. @param {Network} network @param {Keypair} owner @param {import("@stellar/stellar-sdk").Transaction} tx */
async function submit(network, owner, tx) {
  const rpc = server(network);
  tx.sign(owner);
  const sent = await rpc.sendTransaction(tx);
  if (sent.status === "ERROR" || sent.status === "TRY_AGAIN_LATER") throw new Error(`Stellar did not take the transaction (${sent.status}).`);
  // The transaction can't be accepted after its 60 seconds, so this always finds out what happened.
  for (let i = 0; i < 70; i++) {
    await sleep(1000);
    const r = await rpc.getTransaction(sent.hash);
    if (r.status === "SUCCESS") return { tx: sent.hash, value: r.returnValue ? scValToNative(r.returnValue) : undefined };
    if (r.status === "FAILED") throw new Error(`Transaction ${sent.hash} failed.`);
  }
  throw new Error(`Transaction ${sent.hash} did not make it into a ledger.`);
}

/** @param {Network} network @param {Keypair} owner @param {string} contract @param {string} method @param {xdr.ScVal[]} args */
async function send(network, owner, contract, method, ...args) {
  const rpc = server(network);
  const source = await rpc.getAccount(owner.publicKey());
  return submit(network, owner, await rpc.prepareTransaction(build(network, source, contract, method, args)));
}

/** A new test account with test XLM for fees. Testnet only. */
export async function createTestOwner() {
  const owner = Keypair.random();
  for (let i = 0; ; i++) {
    const r = await fetch(`https://friendbot.stellar.org?addr=${owner.publicKey()}`).catch(() => null);
    if (r?.ok) return owner;
    if (i >= 4) throw new Error("Stellar's test faucet is busy. Try again in a minute.");
    await sleep(1500 * (i + 1));
  }
}

/**
 * Open a business: its own Landfall contract, which only `owner` can withdraw from. On mainnet `owner` pays the network
 * in real XLM, and the contracts have not had an independent review yet, so keep amounts modest there.
 * @param {Keypair} owner @param {{ network?: Network }} [options] @returns {Promise<{ contract: string, tx: string }>}
 */
export async function openBusiness(owner, { network = "testnet" } = {}) {
  const { accountFactory, operator } = NETWORKS[network];
  const { tx, value } = await send(network, owner, accountFactory, "open", addr(owner.publicKey()), addr(operator));
  return { contract: String(value), tx };
}

/**
 * Create an invoice. `amount` is in units (see toUnits). Give either `words`, or a 32-byte `reference` of your own.
 * @param {Keypair} owner @param {string} contract
 * @param {{ amount: bigint, due?: Date, words?: import("./index.js").Words, reference?: Uint8Array, network?: Network }} invoice
 * @returns {Promise<{ id: number, tx: string }>}
 */
export async function createInvoice(owner, contract, { amount, due, words, reference, network = "testnet" }) {
  const ref = reference ?? (words && (await referenceFor(words)));
  if (ref?.length !== 32) throw new Error("Give the invoice words, or a 32-byte reference.");
  const seconds = due ? Math.floor(due.getTime() / 1000) : 0;
  const { tx, value } = await send(network, owner, contract, "create_invoice", i128(amount), u64(seconds), xdr.ScVal.scvBytes(ref));
  return { id: Number(value), tx };
}

/**
 * The invoice as the chain has it. Check this before you hand anything over: `settled` means it is fully paid.
 * @param {string} contract @param {number} id @param {{ network?: Network }} [options]
 */
export async function getInvoice(contract, id, { network = "testnet" } = {}) {
  const v = await read(network, contract, "invoice", u64(id));
  const [amount, received, applied, surplus, refunded] = [v.amount, v.received, v.applied, v.surplus, v.refunded].map(BigInt);
  return {
    id,
    status: /** @type {"Open" | "Partial" | "Paid" | "Overpaid" | "Void"} */ (Array.isArray(v.status) ? v.status[0] : v.status),
    settled: applied >= amount,
    amount,
    received,
    applied,
    surplus,
    refunded,
    reference: Buffer.from(v.reference).toString("hex"),
    due: Number(v.due) ? new Date(Number(v.due) * 1000) : null,
    canRefundToChain: Boolean(v.has_refund_route),
  };
}

/**
 * What a business holds: `available` to withdraw, `held` for payers who sent too much, `unassigned` not yet matched.
 * @param {string} contract @param {{ network?: Network }} [options]
 */
export async function getBalances(contract, { network = "testnet" } = {}) {
  const [totals, unassigned] = await Promise.all([read(network, contract, "totals"), read(network, contract, "unassigned")]);
  return { available: BigInt(totals.available), held: BigInt(totals.held), unassigned: BigInt(unassigned) };
}

/** The USDC an account holds. 0 if it has never accepted USDC. @param {string} account @param {{ network?: Network }} [options] */
export async function usdcBalance(account, { network = "testnet" } = {}) {
  const { passphrase, usdcIssuer } = NETWORKS[network];
  try {
    return BigInt(await read(network, new Asset("USDC", usdcIssuer).contractId(passphrase), "balance", addr(account)));
  } catch (e) {
    if (/Contract, #13\)/.test(/** @type {any} */ (e)?.message)) return 0n;
    throw e;
  }
}

/**
 * Send an overpayment back to the chain it came from.
 * @param {Keypair} owner @param {string} contract @param {number} id @param {{ network?: Network }} [options]
 */
export async function refund(owner, contract, id, { network = "testnet" } = {}) {
  const { tx, value } = await send(network, owner, contract, "refund_cctp", addr(owner.publicKey()), u64(id), i128(0n));
  return { tx, amount: BigInt(value) };
}

/**
 * Let the owner's account hold USDC. Needed once before withdrawing to it; doing it again is harmless.
 * @param {Keypair} owner @param {{ network?: Network }} [options]
 */
export async function acceptUsdc(owner, { network = "testnet" } = {}) {
  const source = await server(network).getAccount(owner.publicKey());
  const tx = new TransactionBuilder(source, { fee: "10000", networkPassphrase: NETWORKS[network].passphrase })
    .addOperation(Operation.changeTrust({ asset: new Asset("USDC", NETWORKS[network].usdcIssuer) }))
    .setTimeout(60)
    .build();
  return { tx: (await submit(network, owner, tx)).tx };
}

/**
 * Take money out, to a Stellar account that accepts USDC.
 * @param {Keypair} owner @param {string} contract @param {{ to: string, amount: bigint, network?: Network }} withdrawal
 */
export async function withdraw(owner, contract, { to, amount, network = "testnet" }) {
  const { tx } = await send(network, owner, contract, "withdraw", addr(to), i128(amount));
  return { tx };
}

/**
 * One page of what happened on a contract since `cursor`. Without a cursor it starts about five minutes back.
 * Stellar's public servers keep about seven days; an older cursor is refused, and this starts from the oldest they have.
 * @param {string} contract @param {string | null} [cursor] @param {{ network?: Network }} [options]
 * @returns {Promise<{ events: InvoiceEvent[], cursor: string, more: boolean }>}
 */
export async function eventsSince(contract, cursor = null, { network = "testnet" } = {}) {
  const rpc = server(network);
  const topics = TOPICS.map((t) => [xdr.ScVal.scvSymbol(t).toXDR("base64"), "*"]);
  const filters = [{ type: /** @type {const} */ ("contract"), contractIds: [contract], topics }];
  let res;
  if (cursor) {
    try {
      res = await rpc.getEvents({ cursor, filters, limit: 100 });
    } catch (e) {
      const range = ledgerRange(e);
      if (!range) throw e; // a rate limit or outage must not lose our place
      if (cursorLedger(cursor) >= range.oldest) return { events: [], cursor, more: false }; // this server is behind; ask again later
      res = await rpc.getEvents({ startLedger: range.oldest + 100, filters, limit: 100 });
    }
  } else {
    res = await rpc.getEvents({ startLedger: (await rpc.getLatestLedger()).sequence - 60, filters, limit: 100 });
  }
  /** @type {InvoiceEvent[]} */
  const events = [];
  for (const ev of res.events) {
    const topic = ev.topic.map((t) => scValToNative(t));
    const event = invoiceEvent(network, { id: ev.id, contract, tx: ev.txHash, at: ev.ledgerClosedAt, topic, value: scValToNative(ev.value) });
    if (event) events.push(event);
  }
  return { events, cursor: res.cursor, more: res.events.length === 100 || cursorLedger(res.cursor) < res.latestLedger };
}

/**
 * Watch a contract and hand over each event in order. If `onEvent` throws, the same event is given again, so nothing is
 * lost while your server is down; expect repeats and ignore ids you have seen. Save the cursor to carry on after a restart.
 * @param {string} contract @param {(event: InvoiceEvent) => unknown} onEvent
 * @param {{ network?: Network, cursor?: string | null, pollMs?: number, onCursor?: (cursor: string) => unknown, onProblem?: (e: unknown) => unknown }} [options]
 * @returns {() => void} stop
 */
export function watch(contract, onEvent, { network = "testnet", cursor = null, pollMs = 4000, onCursor, onProblem } = {}) {
  let on = true;
  (async () => {
    while (on) {
      let more = false;
      try {
        const page = await eventsSince(contract, cursor, { network });
        for (const event of page.events) if (on) await onEvent(event);
        if (!on) return;
        cursor = page.cursor;
        more = page.more;
        await onCursor?.(cursor);
      } catch (e) {
        onProblem?.(e);
      }
      await sleep(more ? 250 : pollMs);
    }
  })();
  return () => {
    on = false;
  };
}
