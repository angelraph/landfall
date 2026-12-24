import "server-only";
import { createHash } from "node:crypto";
import { Account, Address, Contract, Keypair, StrKey, TransactionBuilder, nativeToScVal, scValToNative, xdr } from "@stellar/stellar-sdk/base";
import { Api, Server } from "@stellar/stellar-sdk/rpc";
import type { Hex } from "viem";
import { NET } from "./chains";

export const rpc = new Server(NET.rpc);

export const u64 = (n: number | bigint) => nativeToScVal(BigInt(n), { type: "u64" });
export const i128 = (n: bigint) => nativeToScVal(n, { type: "i128" });
export const bytes = (hex: string) => xdr.ScVal.scvBytes(Buffer.from(hex.replace(/^0x/, ""), "hex"));
export const address = (a: string) => new Address(a).toScVal();

/** Contract id (C…) as bytes32, the form CCTP and the EVM factory use. */
export const contractBytes32 = (id: string) => `0x${Buffer.from(StrKey.decodeContract(id)).toString("hex")}` as Hex;
export const isContractId = (id: unknown): id is string => typeof id === "string" && StrKey.isValidContract(id);

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** A read: simulated, never signed. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function view(contract: string, method: string, ...args: xdr.ScVal[]): Promise<any> {
  const tx = new TransactionBuilder(new Account(NET.readAccount, "0"), { fee: "100", networkPassphrase: NET.passphrase })
    .addOperation(new Contract(contract).call(method, ...args))
    .setTimeout(30)
    .build();
  const sim = await rpc.simulateTransaction(tx);
  if (Api.isSimulationError(sim)) throw new Error(sim.error);
  return scValToNative(sim.result!.retval);
}

export function hostedKeypair() {
  const secret = process.env.HOSTED_STELLAR_SECRET?.trim();
  if (!secret) throw new Error("The hosted service has no Stellar key.");
  return Keypair.fromSecret(secret);
}

/**
 * Transactions from one Stellar account queue behind each other, so calls that need no authority are spread over a set
 * of sender accounts derived from the hosted key. An invoice always uses the same sender, so two tabs settling the
 * same payment meet on one sequence number instead of both paying to try.
 */
const SENDERS = 12;
function sender(key: string): Keypair {
  const n = createHash("sha256").update(key).digest()[0] % SENDERS;
  return Keypair.fromRawEd25519Seed(createHash("sha256").update(`landfall-sender-${n}:`).update(hostedKeypair().rawSecretKey()).digest());
}
/** A sender's account, opened by the test network's faucet on first use. */
async function loadAccount(kp: Keypair) {
  try {
    return await rpc.getAccount(kp.publicKey());
  } catch (e) {
    if (!/not found/i.test(e instanceof Error ? e.message : String(e))) throw e;
    await fetch(`https://friendbot.stellar.org?addr=${kp.publicKey()}`, { signal: AbortSignal.timeout(15_000) });
    return rpc.getAccount(kp.publicKey());
  }
}

/** Anyone may make this call: send it from the invoice's sender account. */
export const invokeAnyone = (key: string, contract: string, method: string, ...args: xdr.ScVal[]) =>
  submit(sender(key), new Contract(contract).call(method, ...args)).then((r) => r.hash);
/** This call needs the hosted operator's own signature. */
export const invokeOperator = (contract: string, method: string, ...args: xdr.ScVal[]) =>
  submit(hostedKeypair(), new Contract(contract).call(method, ...args)).then((r) => r.hash);
/** Send an operation that carries its own approvals. The sender only pays the fee. */
export const submitOperation = (key: string, op: xdr.Operation) => submit(sender(key), op);

/** An operation approved by the hosted operator, with everyone else's approvals already in it. */
export const submitAsOperator = (op: xdr.Operation) => submit(hostedKeypair(), op);

/** Sign, submit and wait. If another request used the same sequence number first, build the transaction again. */
async function submit(kp: Keypair, op: xdr.Operation): Promise<{ hash: string; value: xdr.ScVal | undefined }> {
  for (let attempt = 0; ; attempt++) {
    const account = await loadAccount(kp);
    const tx = new TransactionBuilder(account, { fee: "1000000", networkPassphrase: NET.passphrase })
      .addOperation(op)
      .setTimeout(60)
      .build();
    const ready = await rpc.prepareTransaction(tx); // throws with the contract's error if it would fail
    ready.sign(kp);
    const sent = await rpc.sendTransaction(ready);
    let lost = sent.status === "ERROR" || sent.status === "TRY_AGAIN_LATER";
    for (let i = 0; i < 20 && !lost; i++) {
      await sleep(1000);
      const r = await rpc.getTransaction(sent.hash);
      if (r.status === "SUCCESS") return { hash: sent.hash, value: r.returnValue };
      if (r.status === "FAILED") throw new Error(`Transaction ${sent.hash} failed on Stellar.`);
      // Not in a ledger, but its sequence number is used: another transaction took its place, for good.
      if (i >= 4 && i % 3 === 1) {
        const used = BigInt((await rpc.getAccount(kp.publicKey())).sequenceNumber()) >= BigInt(ready.sequence);
        lost = used && (await rpc.getTransaction(sent.hash)).status === "NOT_FOUND";
      }
    }
    if (!lost) throw new Error("Stellar has not confirmed the transaction yet.");
    if (attempt >= 3) throw new Error("Stellar is busy. This will be retried.");
    await sleep(1000 + 1000 * attempt);
  }
}