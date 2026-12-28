"use client";

/**
 * Cash out to a bank, using Stellar's open standards for it: SEP-10 to sign in and SEP-24 for the partner's own form.
 * The partner here is the Stellar Development Foundation's public test anchor, so no real bank is involved. The steps are
 * the ones a licensed partner on mainnet uses; changing partner means changing `anchor` in config.ts.
 */
import { businessFor, fund } from "./business";
import type { NetworkConfig } from "./config";
import { view } from "./stellar";
import { acceptUsdc, connectWallet, signAndSend, signTx, submitSigned, toStroops } from "./wallet";

/** Everything needed to carry on after the page is closed. Kept in this browser until the money has gone. */
export type CashOut = {
  /** The business (its Landfall contract). */
  business: string;
  /** The account the partner is paid from: the owner's own, or a payout account when the owner is a passkey. */
  from: string;
  secret?: string;
  id: string;
  amount: string;
  withdrawn?: string;
  /** The payment to the partner, and when it stops being valid if no ledger took it. */
  paid?: string;
  paidBy?: number;
};
export type Quote = { status: string; send: string; receive: string; currency: string; to: string; memo: string; memoType: string; moreInfo?: string };

const KEY = "landfall.cashout";
export function savedCashOut(business: string): CashOut | null {
  try {
    const c = JSON.parse(localStorage.getItem(KEY) ?? "null") as CashOut | null;
    return c?.business === business ? c : null;
  } catch {
    return null;
  }
}
export const saveCashOut = (c: CashOut | null) => (c ? localStorage.setItem(KEY, JSON.stringify(c)) : localStorage.removeItem(KEY));

async function json<T>(url: string, init?: RequestInit): Promise<T> {
  let r: Response;
  try {
    r = await fetch(url, init);
  } catch {
    throw new Error("The bank partner did not answer. Try again in a moment.");
  }
  const body = await r.json().catch(() => null);
  if (!r.ok || !body) throw new Error(body?.error ? `The bank partner said: ${body.error}` : "The bank partner did not answer. Try again in a moment.");
  return body as T;
}

type Anchor = { auth: string; transfer: string; key: string };
async function anchorInfo(net: NetworkConfig): Promise<Anchor> {
  const r = await fetch(`https://${net.anchor}/.well-known/stellar.toml`).catch(() => null);
  if (!r?.ok) throw new Error("The bank partner did not answer. Try again in a moment.");
  const toml = await r.text();
  const read = (name: string) => new RegExp(`^${name}\\s*=\\s*"([^"]+)"`, "m").exec(toml)?.[1] ?? "";
  return { auth: read("WEB_AUTH_ENDPOINT"), transfer: read("TRANSFER_SERVER_SEP0024"), key: read("SIGNING_KEY") };
}

/** Prove to the partner which account is asking. What is signed is checked first: it can't be a payment. */
async function signIn(net: NetworkConfig, a: Anchor, account: string, secret?: string): Promise<string> {
  const { WebAuth } = await import("@stellar/stellar-sdk");
  const { transaction } = await json<{ transaction: string }>(`${a.auth}?account=${account}&home_domain=${net.anchor}`);
  const { tx, clientAccountID } = WebAuth.readChallengeTx(transaction, a.key, net.passphrase, net.anchor!, new URL(a.auth).host);
  if (clientAccountID !== account) throw new Error("The bank partner's sign-in request is for another account.");
  const signed = await signTx(net, account, tx, secret);
  const { token } = await json<{ token: string }>(a.auth, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ transaction: signed.toXDR() }),
  });
  return token;
}

export type Session = { cashOut: CashOut; token: string; anchor: Anchor };

/** Sign in and open the partner's form. Returns the address of the form. */
export async function startCashOut(net: NetworkConfig, business: string, owner: string, amount: string): Promise<Session & { form: string }> {
  let from = await connectWallet(net, owner);
  if (from !== owner) throw new Error("Switch your wallet to the account that owns this business and try again.");
  let secret: string | undefined;
  if (businessFor(business)?.passkey) {
    // The partner takes ordinary Stellar accounts, and a passkey's is a contract. So the money passes through one made for it.
    const { Keypair } = await import("@stellar/stellar-sdk/base");
    const key = Keypair.random();
    from = key.publicKey();
    secret = key.secret();
    await fund(from);
  }
  const anchor = await anchorInfo(net);
  const token = await signIn(net, anchor, from, secret);
  const { id, url } = await json<{ id: string; url: string }>(`${anchor.transfer}/transactions/withdraw/interactive`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ asset_code: "USDC", asset_issuer: net.usdcIssuer, account: from, amount, lang: "en" }),
  });
  if (!url.startsWith("https://")) throw new Error("The bank partner sent an address that is not secure.");
  const cashOut = { business, from, secret, id, amount };
  saveCashOut(cashOut);
  return { cashOut, token, anchor, form: url };
}

/** Pick up a cash-out after the page was closed. */
export async function resumeCashOut(net: NetworkConfig, cashOut: CashOut): Promise<Session> {
  if (!cashOut.secret && (await connectWallet(net, cashOut.from)) !== cashOut.from) throw new Error("Switch your wallet to the account that started this cash-out.");
  const anchor = await anchorInfo(net);
  return { cashOut, anchor, token: await signIn(net, anchor, cashOut.from, cashOut.secret) };
}

/** Where the partner is with it, and what it will pay. */
export async function readCashOut({ cashOut, token, anchor }: Session): Promise<Quote> {
  const { transaction: t } = await json<{ transaction: Record<string, string> }>(`${anchor.transfer}/transaction?id=${cashOut.id}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return {
    status: t.status,
    send: t.amount_in ?? "",
    receive: t.amount_out ?? "",
    currency: (t.amount_out_asset ?? "").replace("iso4217:", "") || "USD",
    to: t.withdraw_anchor_account ?? "",
    memo: t.withdraw_memo ?? "",
    memoType: t.withdraw_memo_type ?? "",
    moreInfo: t.more_info_url,
  };
}

/**
 * Move the money: out of the business, then to the partner with the reference it asked for. Each step is written down
 * before the next, so pressing the button again after a problem carries on and never pays twice.
 */
export async function sendCashOut(net: NetworkConfig, s: Session, q: Quote, onStage: (s: "withdrawing" | "paying") => void): Promise<CashOut> {
  let c = s.cashOut;
  const keep = (more: Partial<CashOut>) => saveCashOut((c = s.cashOut = { ...c, ...more }));
  const value = toStroops(q.send);
  if (!q.to || !q.memo) throw new Error("The bank partner has not said where to send the money yet.");
  const [base, { Server }] = await Promise.all([import("@stellar/stellar-sdk/base"), import("@stellar/stellar-sdk/rpc")]);
  const server = new Server(net.rpc);

  if (c.paid) {
    // Sent before, but the answer was lost. It can only be sent again once it is certain it never went through.
    const old = await server.getTransaction(c.paid);
    if (old.status === "SUCCESS") return c;
    if (old.status === "NOT_FOUND" && Number(old.latestLedgerCloseTime) <= c.paidBy!)
      throw new Error("The last try is still being confirmed. Wait a minute, then press again.");
  }
  if (!c.withdrawn) {
    onStage("withdrawing");
    await acceptUsdc(net, c.from, c.secret);
    // A page closed at the wrong moment may have withdrawn already.
    const has = BigInt(await view(net, net.usdc, "balance", (b) => [new b.Address(c.from).toScVal()]));
    if (!c.secret || has < value) {
      const owner = await connectWallet(net);
      const { hash } = await signAndSend(net, owner, c.business, "withdraw", (b) => [new b.Address(c.from).toScVal(), b.nativeToScVal(value, { type: "i128" })]);
      keep({ withdrawn: hash });
    } else keep({ withdrawn: "earlier" });
  }
  onStage("paying");
  const tx = new base.TransactionBuilder(await server.getAccount(c.from), {
    fee: "100000",
    networkPassphrase: net.passphrase,
    memo: q.memoType === "id" ? base.Memo.id(q.memo) : q.memoType === "hash" ? base.Memo.hash(Array.from(atob(q.memo), (x) => x.charCodeAt(0).toString(16).padStart(2, "0")).join("")) : base.Memo.text(q.memo),
  })
    .addOperation(base.Operation.payment({ destination: q.to, asset: new base.Asset("USDC", net.usdcIssuer), amount: q.send }))
    .setTimeout(120)
    .build();
  const signed = await signTx(net, c.from, tx, c.secret);
  const paid = Array.from(signed.hash() as Uint8Array, (b) => b.toString(16).padStart(2, "0")).join("");
  keep({ paid, paidBy: Number(tx.timeBounds!.maxTime) });
  await submitSigned(signed, server);
  return c;
}
