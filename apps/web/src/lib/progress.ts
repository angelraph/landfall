import type { NetworkId } from "./config";

/** What POST /api/settle answers. Amounts are strings: `amount` of a move in 6 decimals, everything else in 7. */

export type Move = {
  chain: string;
  /** moving = left the deposit address; approved = signed by Circle; paid = credited on Stellar. */
  stage: "moving" | "approved" | "paid";
  amount: string;
  moveTx: string;
  moveUrl: string;
  /** Only in the answer to the call that settled it. */
  paidTx?: string;
};

export type Refund = {
  chain: string;
  amount: string;
  startTx: string;
  stage: "moving" | "returned";
  arrivedTx?: string;
  arrivedUrl?: string;
};

export type Progress = {
  status: string;
  amount: string;
  received: string;
  surplus: string;
  refunded: string;
  moves: Move[];
  refunds: Refund[];
  /** Problems a later call will retry. */
  waiting: string[];
};

export type SettleRequest = { account: string; id: number; refundTo?: string; network: NetworkId };

async function post<T>(path: string, body: unknown): Promise<T> {
  const r = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = (await r.json().catch(() => ({}))) as T & { error?: string };
  if (!r.ok) throw new Error(j.error ?? "The service did not answer. Try again in a moment.");
  return j;
}

/** Ask the hosted service to move this invoice's payment forward one step. */
export const settle = (b: SettleRequest) => post<Progress>("/api/settle", b);

/** The page is being closed: ask the service to finish the payment without it. Works while the page unloads. */
export const leave = (b: SettleRequest) =>
  navigator.sendBeacon?.("/api/settle", new Blob([JSON.stringify({ ...b, leaving: true })], { type: "application/json" }));

export type TryPayment = { chain: string; amount: string; from: string; depositAddress: string; tx: string; url: string };
/** Ask the demo customer to pay a trial invoice with real test USDC. */
export const tryPay = (b: { account: string; id: number }) => post<TryPayment>("/api/try-pay", b);
