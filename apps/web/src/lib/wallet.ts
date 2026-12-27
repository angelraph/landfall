"use client";

/**
 * Signing. A visitor's own wallet (Varial, formerly Freighter) signs, unless the account is a business opened on
 * this site: then its passkey signs on the device, or its test key signs here.
 */
import { myBusinesses } from "./business";
import type { NetworkConfig } from "./config";
import { callWithPasskey } from "./passkey";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

export const WALLET = "Varial (formerly Freighter)";
export const WALLET_URL = "https://varialwallet.com";

let looking: Promise<boolean> | null = null;
let missed = false;

/**
 * Finds the wallet extension. Chrome puts extensions to sleep, and waking one can take many seconds on a busy
 * computer (8.7 seconds measured with Varial 5.55). The wallet's own library stops after two and reports no wallet, so
 * we ask it directly, more than once, and wait. Pages call this early, so the wallet is awake before it's needed.
 */
export function findWallet(): Promise<boolean> {
  looking ??= new Promise<boolean>((resolve) => {
    const finish = (found: boolean) => {
      clearInterval(again);
      clearTimeout(limit);
      window.removeEventListener("message", heard);
      missed = !found;
      if (!found) looking = null; // the next try starts afresh
      resolve(found);
    };
    const heard = (e: MessageEvent) => {
      if (e.source === window && e.data?.source === "FREIGHTER_EXTERNAL_MSG_RESPONSE" && e.data.isConnected === true) finish(true);
    };
    const ask = () =>
      window.postMessage({ source: "FREIGHTER_EXTERNAL_MSG_REQUEST", messageId: Date.now() + Math.random(), type: "REQUEST_CONNECTION_STATUS" }, window.location.origin);
    window.addEventListener("message", heard);
    const again = setInterval(ask, 1000);
    // Phones rarely have extensions, and a wallet that missed a long wait is most likely not there.
    const limit = setTimeout(() => finish(false), onPhone() || missed ? 6_000 : 20_000);
    ask();
  });
  return looking;
}

const onPhone = () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

/** A test business whose key is here or on the device. Live payments are never signed for here: it always asks the wallet. */
const trialKey = (net: NetworkConfig, match: (b: { account: string; owner: string }) => boolean) =>
  net.id === "testnet" ? myBusinesses().find((b) => (b.passkey || b.secret) && match(b)) : undefined;

/** The account that will sign: the trial business's owner when one is open, otherwise the visitor's wallet. */
export async function connectWallet(net: NetworkConfig): Promise<string> {
  const trial = trialKey(net, (b) => b.account === net.landfall);
  return trial ? trial.owner : connectExtension(net);
}

/** Always the visitor's own wallet, for paying. */
export async function connectExtension(net: NetworkConfig): Promise<string> {
  const [f, found] = await Promise.all([import("@stellar/varial-sdk"), findWallet()]);
  if (!found) {
    throw new Error(
      onPhone()
        ? `Connecting a Stellar wallet works on a computer for now. Open this page on a computer that has ${WALLET}.`
        : `${WALLET} didn't answer. Check that it's installed and switched on in this browser profile, reload the page, then try again.`,
    );
  }
  const acc = await f.requestAccess();
  if (acc.error) throw new Error(String(acc.error.message ?? acc.error));
  const n = await f.getNetwork();
  if (!n.error && n.networkPassphrase && n.networkPassphrase !== net.passphrase) {
    throw new Error(`Switch your wallet to ${net.label} and try again.`);
  }
  return acc.address;
}

/** The most to offer the network for a place in a ledger, in stroops. It takes what others pay, usually far less. */
const FEE = "1000000";

export type TxStep = "building" | "signing" | "submitting" | "confirming" | "done";

/** Contract errors a person can act on (contracts/landfall/src/types.rs). */
const REASONS: Record<number, string> = {
  1: "That invoice does not exist.",
  2: "That amount is not valid.",
  3: "This invoice can't take a payment any more.",
  6: "That is more than is available.",
  8: "There is no extra money to send back on this invoice.",
  9: "This payment came without a return address, so choose where to send the extra.",
  15: "Only the owner of this business can do that.",
};
function explain(e: unknown): Error {
  const m = e instanceof Error ? e.message : String(e);
  const code = m.match(/Error\(Contract, #(\d+)\)/)?.[1];
  return new Error((code && REASONS[Number(code)]) || (m.length > 200 ? "Stellar refused this transaction. Nothing was sent." : m));
}

/** Build, simulate, sign, submit and wait. Returns the transaction hash and what the contract returned. */
export async function signAndSend(
  net: NetworkConfig,
  source: string,
  contractId: string,
  method: string,
  args: (base: Any) => Any[],
  onStep?: (s: TxStep) => void,
  secret?: string,
): Promise<{ hash: string; value: Any }> {
  const passkey = trialKey(net, (b) => b.owner === source)?.passkey;
  if (passkey) {
    onStep?.("building");
    try {
      const r = await callWithPasskey(net, passkey, source, contractId, method, args, () => onStep?.("signing"), () => onStep?.("submitting"));
      onStep?.("done");
      return r;
    } catch (e) {
      throw explain(e);
    }
  }
  const [base, rpc] = await Promise.all([import("@stellar/stellar-sdk/base"), import("@stellar/stellar-sdk/rpc")]);
  const server = new rpc.Server(net.rpc);
  onStep?.("building");
  let prepared: Any;
  try {
    const account = await server.getAccount(source);
    const tx = new base.TransactionBuilder(account, { fee: FEE, networkPassphrase: net.passphrase })
      .addOperation(new base.Contract(contractId).call(method, ...args(base)))
      .setTimeout(120)
      .build();
    prepared = await server.prepareTransaction(tx);
  } catch (e) {
    throw explain(e);
  }

  return signAndSubmit(net, source, prepared, server, onStep, secret);
}

/**
 * The most a call can cost its sender, in stroops, from a dry run. Throws a plain message when the wallet can't pay it.
 */
export async function costOf(net: NetworkConfig, source: string, contractId: string, method: string, args: (base: Any) => Any[]): Promise<bigint> {
  const r = await fetch(`${net.horizon}/accounts/${source}`);
  if (r.status === 404) throw new Error("This wallet's account isn't open on Stellar yet. Add some XLM to it first.");
  if (!r.ok) throw new Error("Stellar did not answer. Try again in a moment.");
  const a = (await r.json()) as { subentry_count: number; num_sponsoring?: number; num_sponsored?: number; balances: { asset_type: string; balance: string; selling_liabilities?: string }[] };
  const [base, rpc] = await Promise.all([import("@stellar/stellar-sdk/base"), import("@stellar/stellar-sdk/rpc")]);
  const server = new rpc.Server(net.rpc);
  let cost: bigint;
  try {
    const tx = new base.TransactionBuilder(await server.getAccount(source), { fee: FEE, networkPassphrase: net.passphrase })
      .addOperation(new base.Contract(contractId).call(method, ...args(base)))
      .setTimeout(120)
      .build();
    cost = BigInt((await server.prepareTransaction(tx)).fee);
  } catch (e) {
    throw explain(e);
  }
  // Stellar keeps half an XLM in the account for each thing it holds, plus one.
  const xlm = a.balances.find((b) => b.asset_type === "native");
  const kept = BigInt(2 + a.subentry_count + (a.num_sponsoring ?? 0) - (a.num_sponsored ?? 0)) * 5_000_000n + toStroops(xlm?.selling_liabilities ?? "0");
  const free = toStroops(xlm?.balance ?? "0") - kept;
  if (free < cost) {
    const show = (v: bigint) => (Number(v < 0n ? 0n : v) / 1e7).toFixed(2);
    throw new Error(`Opening can cost up to ${show(cost)} XLM, and this wallet has ${show(free)} XLM free to spend. Add XLM and try again.`);
  }
  return cost;
}

/** Make sure an account can hold USDC, which Stellar asks each classic account to accept once. */
export async function acceptUsdc(net: NetworkConfig, account: string, secret?: string): Promise<void> {
  if (account.startsWith("C")) return; // contract accounts can hold any token already
  const r = await fetch(`${net.horizon}/accounts/${account}`);
  if (!r.ok) throw new Error("This wallet's account isn't open on Stellar yet. It needs a small amount of XLM first.");
  const { balances } = (await r.json()) as { balances: { asset_code?: string; asset_issuer?: string }[] };
  if (balances.some((b) => b.asset_code === "USDC" && b.asset_issuer === net.usdcIssuer)) return;
  const [base, rpc] = await Promise.all([import("@stellar/stellar-sdk/base"), import("@stellar/stellar-sdk/rpc")]);
  const server = new rpc.Server(net.rpc);
  const tx = new base.TransactionBuilder(await server.getAccount(account), { fee: "100000", networkPassphrase: net.passphrase })
    .addOperation(base.Operation.changeTrust({ asset: new base.Asset("USDC", net.usdcIssuer) }))
    .setTimeout(120)
    .build();
  await signAndSubmit(net, account, tx, server, undefined, secret);
}

async function signAndSubmit(net: NetworkConfig, source: string, tx: Any, server: Any, onStep?: (s: TxStep) => void, secret?: string) {
  onStep?.("signing");
  return submitSigned(await signTx(net, source, tx, secret), server, onStep);
}

/** Sign with this account's key if this browser has it, otherwise ask the visitor's wallet. */
export async function signTx(net: NetworkConfig, source: string, tx: Any, secret?: string): Promise<Any> {
  const base = await import("@stellar/stellar-sdk/base");
  const key = secret ?? trialKey(net, (b) => b.owner === source)?.secret;
  if (key) {
    tx.sign(base.Keypair.fromSecret(key));
    return tx;
  }
  const f = await import("@stellar/varial-sdk");
  const signed = await f.signTransaction(tx.toXDR(), { networkPassphrase: net.passphrase, address: source });
  if (signed.error) throw new Error(String(signed.error.message ?? signed.error));
  return base.TransactionBuilder.fromXDR(signed.signedTxXdr, net.passphrase);
}

/** Submit a signed transaction and wait for a ledger to take it. */
export async function submitSigned(ready: Any, server: Any, onStep?: (s: TxStep) => void) {
  const base = await import("@stellar/stellar-sdk/base");
  onStep?.("submitting");
  const sent: Any = await server.sendTransaction(ready);
  if (sent.status === "ERROR") throw new Error("The network rejected the transaction.");
  onStep?.("confirming");
  const hash: string = sent.hash;
  for (let i = 0; i < 45; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    const g: Any = await server.getTransaction(hash).catch(() => ({ status: "NOT_FOUND" }));
    if (g.status === "SUCCESS") {
      onStep?.("done");
      return { hash, value: g.returnValue ? base.scValToNative(g.returnValue) : null };
    }
    if (g.status === "FAILED") throw new Error(`Transaction failed on-chain (${hash.slice(0, 10)}…).`);
  }
  throw new Error("Timed out waiting for confirmation.");
}
/** Convert a decimal USDC string to 7-decimal units. */
export function toStroops(v: string): bigint {
  const [w, f = ""] = v.trim().split(".");
  if (!/^\d+$/.test(w || "0") || !/^\d*$/.test(f)) throw new Error("Enter a valid amount");
  return BigInt(w || "0") * 10_000_000n + BigInt((f + "0000000").slice(0, 7));
}
