import "server-only";
import { createHash } from "node:crypto";
import { Account, Address, Contract, Keypair, StrKey, TransactionBuilder, nativeToScVal, scValToNative, xdr } from "@stellar/stellar-sdk/base";
import { Api } from "@stellar/stellar-sdk/rpc";
import type { Hex } from "viem";
import { TESTNET, type Service } from "./chains";

export const u64 = (n: number | bigint) => nativeToScVal(BigInt(n), { type: "u64" });
export const i128 = (n: bigint) => nativeToScVal(n, { type: "i128" });
export const bytes = (hex: string) => xdr.ScVal.scvBytes(Buffer.from(hex.replace(/^0x/, ""), "hex"));
export const address = (a: string) => new Address(a).toScVal();

/** Contract id (C…) as bytes32, the form CCTP and the EVM factory use. */
export const contractBytes32 = (id: string) => `0x${Buffer.from(StrKey.decodeContract(id)).toString("hex")}` as Hex;
export const isContractId = (id: unknown): id is string => typeof id === "string" && StrKey.isValidContract(id);

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Public servers limit how often they are asked. If one says so, wait and ask again. For reads only. */
export async function patiently<T>(ask: () => Promise<T>): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await ask();
    } catch (e) {
      if (i >= 3 || !/\b429\b|too many requests/i.test(e instanceof Error ? e.message : JSON.stringify(e))) throw e;
      await sleep(1000 * 2 ** i + Math.random() * 500);
    }
  }
}

/** A read: simulated, never signed. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function view(s: Service, contract: string, method: string, ...args: xdr.ScVal[]): Promise<any> {
  const tx = new TransactionBuilder(new Account(s.net.readAccount, "0"), { fee: "100", networkPassphrase: s.net.passphrase })
    .addOperation(new Contract(contract).call(method, ...args))
    .setTimeout(30)
    .build();
  const sim = await patiently(() => s.rpc.simulateTransaction(tx));
  if (Api.isSimulationError(sim)) throw new Error(sim.error);
  return scValToNative(sim.result!.retval);
}

export function hostedKeypair(s: Service) {
  const secret = process.env[s.keys.stellar]?.trim();
  if (!secret) throw new Error("The hosted service has no Stellar key.");
  return Keypair.fromSecret(secret);
}

/**
 * Transactions from one Stellar account queue behind each other, so calls that need no authority are spread over a set
 * of sender accounts derived from the hosted key. An invoice always uses the same sender, so two tabs settling the
 * same payment meet on one sequence number instead of both paying to try. Mainnet has one sender, the operator.
 */
function sender(s: Service, key: string): Keypair {
  if (!s.senders) return hostedKeypair(s);
  const n = createHash("sha256").update(key).digest()[0] % s.senders;
  return Keypair.fromRawEd25519Seed(createHash("sha256").update(`landfall-sender-${n}:`).update(hostedKeypair(s).rawSecretKey()).digest());
}
/** A sender's account. On the test network its faucet opens it on first use. */
async function loadAccount(s: Service, kp: Keypair) {
  try {
    return await s.rpc.getAccount(kp.publicKey());
  } catch (e) {
    if (s !== TESTNET || !/not found/i.test(e instanceof Error ? e.message : String(e))) throw e;
    await fetch(`https://friendbot.stellar.org?addr=${kp.publicKey()}`, { signal: AbortSignal.timeout(15_000) });
    return s.rpc.getAccount(kp.publicKey());
  }
}

/** Anyone may make this call: send it from the invoice's sender account. */
export const invokeAnyone = (s: Service, key: string, contract: string, method: string, ...args: xdr.ScVal[]) =>
  submit(s, sender(s, key), new Contract(contract).call(method, ...args)).then((r) => r.hash);
/** This call needs the hosted operator's own signature. */
export const invokeOperator = (s: Service, contract: string, method: string, ...args: xdr.ScVal[]) =>
  submit(s, hostedKeypair(s), new Contract(contract).call(method, ...args)).then((r) => r.hash);
/** Send an operation that carries its own approvals. The sender only pays the fee. */
export const submitOperation = (s: Service, key: string, op: xdr.Operation) => submit(s, sender(s, key), op);

/** An operation approved by the hosted operator, with everyone else's approvals already in it. */
export const submitAsOperator = (s: Service, op: xdr.Operation) => submit(s, hostedKeypair(s), op);

/** Sign, submit and wait. If another request used the same sequence number first, build the transaction again. */
async function submit(s: Service, kp: Keypair, op: xdr.Operation): Promise<{ hash: string; value: xdr.ScVal | undefined }> {
  for (let attempt = 0; ; attempt++) {
    const account = await loadAccount(s, kp);
    const tx = new TransactionBuilder(account, { fee: s.fee, networkPassphrase: s.net.passphrase })
      .addOperation(op)
      .setTimeout(60)
      .build();
    const ready = await s.rpc.prepareTransaction(tx); // throws with the contract's error if it would fail
    ready.sign(kp);
    const sent = await s.rpc.sendTransaction(ready);
    let lost = sent.status === "ERROR" || sent.status === "TRY_AGAIN_LATER";
    for (let i = 0; i < 20 && !lost; i++) {
      await sleep(1000);
      const r = await s.rpc.getTransaction(sent.hash);
      if (r.status === "SUCCESS") return { hash: sent.hash, value: r.returnValue };
      if (r.status === "FAILED") throw new Error(`Transaction ${sent.hash} failed on Stellar.`);
      // Not in a ledger, but its sequence number is used: another transaction took its place, for good.
      if (i >= 4 && i % 3 === 1) {
        const used = BigInt((await s.rpc.getAccount(kp.publicKey())).sequenceNumber()) >= BigInt(ready.sequence);
        lost = used && (await s.rpc.getTransaction(sent.hash)).status === "NOT_FOUND";
      }
    }
    if (!lost) throw new Error("Stellar has not confirmed the transaction yet.");
    if (attempt >= 3) throw new Error("Stellar is busy. This will be retried.");
    await sleep(1000 + 1000 * attempt);
  }
}