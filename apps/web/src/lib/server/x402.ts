import "server-only";
import { createHash } from "node:crypto";
import type { PaymentPayload, PaymentRequirements } from "@x402/core/types";
import { createEd25519Signer } from "@x402/stellar";
import { ExactStellarScheme } from "@x402/stellar/exact/facilitator";
import { Address, Contract, Operation, TransactionBuilder, scValToNative, xdr } from "@stellar/stellar-sdk/base";
import { TESTNET } from "./chains";
import { address, bytes, hostedKeypair, i128, submitAsOperator, u64 } from "./stellar";

/**
 * Lets software pay an invoice over HTTP with x402. The payer signs one approval, "transfer this much USDC to this
 * business", with any standard x402 client. The official x402 package checks it; then contracts/agent-pay moves the
 * money and credits the invoice in the same transaction, so a payment can never arrive without its invoice.
 */

/** Test money only. */
const NET = TESTNET.net;

/** How long the payer's approval lasts. */
const SECONDS = 60;

export const requirements = (account: string, due: bigint): PaymentRequirements => ({
  scheme: "exact",
  network: "stellar:testnet",
  asset: NET.usdc,
  amount: String(due),
  payTo: account,
  maxTimeoutSeconds: SECONDS,
  extra: { areFeesSponsored: true },
});

export class PaymentRefused extends Error {}

export async function payWithX402(account: string, id: number, due: bigint, payment: PaymentPayload) {
  const operator = hostedKeypair(TESTNET);
  const checker = new ExactStellarScheme([createEd25519Signer(operator.secret(), "stellar:testnet")], {
    rpcConfig: { url: NET.rpc, horizonUrl: NET.horizon },
    maxTransactionFeeStroops: 5_000_000, // the package's 0.005 XLM is below what Stellar charges for a transfer today
  });
  const checked = await checker.verify(payment, requirements(account, due));
  if (!checked.isValid) throw new PaymentRefused(checked.invalidReason ?? "invalid_payment");

  const tx = TransactionBuilder.fromXDR(String(payment.payload.transaction), NET.passphrase);
  const op = tx.operations[0];
  if (op.type !== "invokeHostFunction" || op.func.type !== "hostFunctionTypeInvokeContract") throw new PaymentRefused("invalid_payment");
  const payer = String(scValToNative(op.func.invokeContract.args[0]));
  const approvals = op.auth ?? [];
  // Each approval has its own one-time number, so its hash names this payment and no other.
  const reference = createHash("sha256").update("x402:").update(approvals.map((a) => a.toXDR("base64")).join()).digest("hex");

  const by = operator.publicKey();
  const credit = [address(by), u64(id), i128(due), bytes(reference)];
  const args = [address(by), address(payer), address(NET.usdc), address(account), u64(id), i128(due), bytes(reference)];
  const call = (contract: string, functionName: string, a: xdr.ScVal[]) =>
    xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(
      new xdr.InvokeContractArgs({ contractAddress: new Address(contract).toScAddress(), functionName, args: a }),
    );
  // Our own approval: this one call, and the credit it makes. Nothing else can be done with it.
  const ours = new xdr.SorobanAuthorizationEntry({
    credentials: xdr.SorobanCredentials.sorobanCredentialsSourceAccount(),
    rootInvocation: new xdr.SorobanAuthorizedInvocation({
      function: call(NET.agentPay!, "pay", args),
      subInvocations: [new xdr.SorobanAuthorizedInvocation({ function: call(account, "attribute", credit), subInvocations: [] })],
    }),
  });
  const func = new Contract(NET.agentPay!).call("pay", ...args).body;
  if (func.type !== "invokeHostFunction") throw new Error("unreachable");
  const { hash } = await submitAsOperator(TESTNET, Operation.invokeHostFunction({ func: func.invokeHostFunctionOp.hostFunction, auth: [ours, ...approvals] }));
  return { tx: hash, payer };
}
