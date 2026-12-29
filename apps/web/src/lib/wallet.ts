"use client";

/**
 * Signing. A visitor's own wallet signs, unless the account is a business opened on
 * this site: then its passkey signs on the device, or its test key signs here.
 */
import { myBusinesses } from "./business";
import type { NetworkConfig } from "./config";
import { callWithPasskey } from "./passkey";
import { reasonOf, requestWallet, type Wallet } from "./wallets";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

/** A test business whose key is here or on the device. Live payments are never signed for here: it always asks the wallet. */
const trialKey = (net: NetworkConfig, match: (b: { account: string; owner: string }) => boolean) =>
  net.id === "testnet" ? myBusinesses().find((b) => (b.passkey || b.secret) && match(b)) : undefined;

/** The wallet chosen on this visit. A reload, or a refusal, asks again. */
let chosen: { wallet: Wallet; address: string; net: string } | null = null;

/** The account that will sign: the trial business's owner when one is open, otherwise the visitor's wallet. */
export async function connectWallet(net: NetworkConfig, expected?: string): Promise<string> {
  const trial = trialKey(net, (b) => b.account === net.landfall);
  return trial ? trial.owner : connectExtension(net, expected);
}

/** Always the visitor's own wallet. `expected` is the account it should hold, when only one will do. */
export async function connectExtension(net: NetworkConfig, expected?: string): Promise<string> {
  if (chosen?.net === net.id) {
    // Varial can be switched to another account at any moment, so ask it. The others keep the one they shared.
    if (chosen.wallet.id === "varial") chosen.address = await chosen.wallet.connect(net, () => {}).catch((e) => forget(e));
    if (!expected || chosen.address === expected) return chosen.address;
  }
  const c = await new Promise<{ wallet: Wallet; address: string }>((resolve, reject) => requestWallet({ kind: "choose", net, expected, resolve, reject }));
  chosen = { ...c, net: net.id };
  return c.address;
}
function forget(e: unknown): never {
  chosen = null;
  throw new Error(reasonOf(e));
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
      .setTimeout(600)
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
      .setTimeout(600)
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
    .setTimeout(600)
    .build();
  await signAndSubmit(net, account, tx, server, undefined, secret);
}

async function signAndSubmit(net: NetworkConfig, source: string, tx: Any, server: Any, onStep?: (s: TxStep) => void, secret?: string) {
  onStep?.("signing");
  return submitSigned(await signTx(net, source, tx, secret), server, onStep);
}

/** A wallet must return the very transaction we built, signed by the account that sends it. */
export function sameAndSigned(built: Any, signed: Any, source: string, base: Any): boolean {
  const hash: Uint8Array = signed.hash();
  const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((v, i) => v === b[i]);
  if (!same(built.hash(), hash)) return false;
  const key = base.Keypair.fromPublicKey(source);
  return signed.signatures.some((s: Any) => {
    const raw = typeof s.signature === "function" ? s.signature() : s.signature;
    const bytes = raw?.toBytes ? raw.toBytes() : raw;
    try {
      return key.verify(hash, bytes);
    } catch {
      return false;
    }
  });
}

/** Sign with this account's key if this browser has it, otherwise ask the visitor's wallet. */
export async function signTx(net: NetworkConfig, source: string, tx: Any, secret?: string): Promise<Any> {
  const base = await import("@stellar/stellar-sdk/base");
  const key = secret ?? trialKey(net, (b) => b.owner === source)?.secret;
  if (key) {
    tx.sign(base.Keypair.fromSecret(key));
    return tx;
  }
  if (chosen?.address !== source || chosen.net !== net.id) await connectExtension(net, source);
  const { wallet, address } = chosen!;
  if (address !== source) throw new Error(`Switch your wallet to ${source.slice(0, 5)}…${source.slice(-5)} and try again.`);
  const go = () => wallet.sign(net, tx.toXDR(), source);
  const xdr = await (wallet.opensWindow || wallet.id === "phone"
    ? new Promise<string>((resolve, reject) => requestWallet({ kind: "approve", wallet, go, resolve, reject }))
    : go()
  ).catch(forget);
  const signed = base.TransactionBuilder.fromXDR(xdr, net.passphrase);
  if (!sameAndSigned(tx, signed, source, base)) {
    chosen = null;
    throw new Error(`${wallet.name} signed with a different account or network, so nothing was sent. Switch it to ${net.label} and try again.`);
  }
  return signed;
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
