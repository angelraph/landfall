import "server-only";
import { Address, Operation, inspectAuthEntry, xdr } from "@stellar/stellar-sdk/base";
import { TESTNET } from "./chains";
import { isServed } from "./settle";
import { submitOperation } from "./stellar";

export class Refused extends Error {}

/** What a business does with its own Landfall contract. */
const OWNER_CALLS = new Set(["create_invoice", "void_invoice", "withdraw", "refund_cctp", "refund_stellar", "set_operator"]);

/** Only calls that open an account or act on one are carried; the fee payer is not a free transaction service. */
async function allowed(contract: string, method: string) {
  const { factory, passkeys } = TESTNET.net.accounts!;
  if (contract === factory || contract === passkeys) return method === "open";
  return OWNER_CALLS.has(method) && (await isServed(TESTNET, contract));
}

export async function relay(funcXdr: string, authXdr: string[]) {
  let func: xdr.HostFunction;
  let auth: xdr.SorobanAuthorizationEntry[];
  let contract: string;
  let method: string;
  try {
    func = xdr.HostFunction.fromXDR(funcXdr, "base64");
    auth = authXdr.map((a) => xdr.SorobanAuthorizationEntry.fromXDR(a, "base64"));
    if (func.type !== "hostFunctionTypeInvokeContract") throw new Error();
    contract = Address.fromScAddress(func.invokeContract.contractAddress).toString();
    method = func.invokeContract.functionName.toString();
  } catch {
    throw new Refused("That is not a contract call.");
  }
  // An entry without its own signature would borrow the fee payer's.
  if (auth.some((a) => !inspectAuthEntry(a).address)) throw new Refused("Every approval must carry its own signature.");
  // Only opening a passkey account needs no approval. Anything else without one would fail on-chain, at our cost.
  if (!auth.length && contract !== TESTNET.net.accounts!.passkeys) throw new Refused("This call needs its owner's approval.");
  if (!(await allowed(contract, method))) throw new Refused("This service does not carry that call.");
  const { hash, value } = await submitOperation(TESTNET, funcXdr + authXdr.join(), Operation.invokeHostFunction({ func, auth }));
  return { hash, value: value ? value.toXDR("base64") : null };
}
