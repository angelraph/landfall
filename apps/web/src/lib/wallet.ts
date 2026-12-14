"use client";

/**
 * Freighter wallet integration: connect, then sign and submit real Soroban calls to Landfall.
 * Nothing here holds keys; the wallet signs.
 */
import type { NetworkConfig } from "./config";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

export async function connectFreighter(net: NetworkConfig): Promise<string> {
  const f = await import("@stellar/freighter-api");
  const c = await f.isConnected();
  if (!c.isConnected) {
    throw new Error("Freighter is not installed. Get it at freighter.app, or pay with the W address instead.");
  }
  const acc = await f.requestAccess();
  if (acc.error) throw new Error(String(acc.error.message ?? acc.error));
  const n = await f.getNetwork();
  if (!n.error && n.networkPassphrase && n.networkPassphrase !== net.passphrase) {
    throw new Error(`Switch Freighter to ${net.label} and try again.`);
  }
  return acc.address;
}

export type TxStep = "building" | "signing" | "submitting" | "confirming" | "done";

/** Build, simulate, sign with Freighter, submit and wait. Returns the tx hash. */
export async function invokeWithFreighter(
  net: NetworkConfig,
  source: string,
  contractId: string,
  method: string,
  args: (base: Any) => Any[],
  onStep?: (s: TxStep) => void,
): Promise<string> {
  const [base, rpc, f] = await Promise.all([
    import("@stellar/stellar-sdk/base"),
    import("@stellar/stellar-sdk/rpc"),
    import("@stellar/freighter-api"),
  ]);
  const server = new rpc.Server(net.rpc);
  onStep?.("building");
  const account = await server.getAccount(source);
  const tx = new base.TransactionBuilder(account, { fee: "1000000", networkPassphrase: net.passphrase })
    .addOperation(new base.Contract(contractId).call(method, ...args(base)))
    .setTimeout(120)
    .build();
  const prepared = await server.prepareTransaction(tx);
  onStep?.("signing");
  const signed = await f.signTransaction(prepared.toXDR(), { networkPassphrase: net.passphrase, address: source });
  if (signed.error) throw new Error(String(signed.error.message ?? signed.error));
  onStep?.("submitting");
  const ready = base.TransactionBuilder.fromXDR(signed.signedTxXdr, net.passphrase);
  const sent: Any = await server.sendTransaction(ready);
  if (sent.status === "ERROR") throw new Error("The network rejected the transaction.");
  onStep?.("confirming");
  const hash: string = sent.hash;
  for (let i = 0; i < 30; i++) {
    await new Promise((r) => setTimeout(r, 1500));
    const g: Any = await server.getTransaction(hash);
    if (g.status === "SUCCESS") {
      onStep?.("done");
      return hash;
    }
    if (g.status === "FAILED") throw new Error(`Transaction failed on-chain (${hash.slice(0, 10)}…).`);
  }
  throw new Error("Timed out waiting for confirmation.");
}

/** Convert a decimal USDC string to 7-decimal stroops. */
export function toStroops(v: string): bigint {
  const [w, f = ""] = v.trim().split(".");
  if (!/^\d+$/.test(w || "0") || !/^\d*$/.test(f)) throw new Error("Enter a valid amount");
  return BigInt(w || "0") * 10_000_000n + BigInt((f + "0000000").slice(0, 7));
}
