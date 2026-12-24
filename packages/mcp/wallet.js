/**
 * The assistant's own test account and its spending limits. The key is made on this computer, stays in one file, and is
 * never shown to the assistant: no tool returns it.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { x402Client, x402HTTPClient } from "@x402/core/client";
import { createEd25519Signer } from "@x402/stellar";
import { ExactStellarScheme } from "@x402/stellar/exact/client";
import { Asset, Keypair } from "@stellar/stellar-sdk";
import { NETWORKS, SITE, fromUnits, toUnits } from "@landfall/sdk";
import { acceptUsdc, createTestOwner } from "@landfall/sdk/stellar";

const FILE = process.env.LANDFALL_AGENT_FILE ?? join(homedir(), ".landfall", "agent-testnet.json");
export const USDC = new Asset("USDC", NETWORKS.testnet.usdcIssuer).contractId(NETWORKS.testnet.passphrase);
/** The most this assistant may spend in a day. Set by the person, in the server's settings, not by the assistant. */
export const DAILY_LIMIT = toUnits(process.env.LANDFALL_DAILY_LIMIT ?? "1");

/** @typedef {{ secret: string, ready?: boolean, contract?: string, name?: string, spent?: { at: number, units: string }[], payers?: Record<string, string> }} State */

/** @returns {State | null} */
export function load() {
  try {
    return JSON.parse(readFileSync(FILE, "utf8"));
  } catch (e) {
    if (/** @type {any} */ (e).code === "ENOENT") return null;
    throw new Error(`Could not read ${FILE}.`);
  }
}
/** @param {State} s */
export function save(s) {
  mkdirSync(dirname(FILE), { recursive: true });
  writeFileSync(FILE, JSON.stringify(s, null, 2), { mode: 0o600 });
}

/** The account that signs, made on first use. */
export async function wallet() {
  let state = load();
  if (!state) {
    state = { secret: (await createTestOwner()).secret() };
    save(state); // before anything can be sent to it
  }
  const key = Keypair.fromSecret(state.secret);
  if (!state.ready) {
    await acceptUsdc(key);
    state = { ...state, ready: true };
    save(state);
  }
  return { key, state };
}

const DAY = 86_400_000;
/** @param {State} s */
export const spentToday = (s) => (s.spent ?? []).filter((x) => x.at > Date.now() - DAY).reduce((n, x) => n + BigInt(x.units), 0n);

/** The business contract and invoice number in a Landfall link. Everything else in the link is ignored. @param {string} link */
export function readLink(link) {
  let url;
  try {
    url = new URL(link);
  } catch {
    throw new Error("That is not a link.");
  }
  if (url.origin !== new URL(SITE).origin) throw new Error("That is not a Landfall link.");
  if (url.searchParams.get("net") === "mainnet") throw new Error("This assistant only uses test money.");
  const path = /^\/api\/x402\/(C[A-Z2-7]{55})\/(\d+)$/.exec(url.pathname);
  const contract = path?.[1] ?? url.searchParams.get("m") ?? "";
  const id = Number(path?.[2] ?? url.searchParams.get("id"));
  if (!/^C[A-Z2-7]{55}$/.test(contract) || !Number.isSafeInteger(id) || id < 1) throw new Error("That link does not name an invoice.");
  return { contract, id };
}

/**
 * Why a request for payment must be refused, or null. Checked here, against what will really be signed.
 * @param {{ scheme: string, network: string, asset: string, payTo: string, amount: string }} ask
 * @param {{ contract: string, most: bigint, spent: bigint }} rules
 */
export function objection(ask, { contract, most, spent }) {
  if (ask.scheme !== "exact" || ask.network !== "stellar:testnet" || ask.asset !== USDC) return "It does not ask for test USDC on Stellar.";
  if (ask.payTo !== contract) return "It asks to pay a different business.";
  if (!/^\d+$/.test(ask.amount) || BigInt(ask.amount) <= 0n) return "It does not name an amount.";
  const amount = BigInt(ask.amount);
  if (amount > most) return `It asks for ${fromUnits(amount)} USDC, more than the ${fromUnits(most)} you allowed.`;
  if (spent + amount > DAILY_LIMIT) return `It would pass the daily limit of ${fromUnits(DAILY_LIMIT)} USDC set by this assistant's owner (${fromUnits(spent)} spent today).`;
  return null;
}

/** Pay an invoice with the standard x402 client. @param {string} url @param {string} contract @param {bigint} most */
export async function payX402(url, contract, most) {
  const { key } = await wallet();
  const first = await fetch(url);
  const answer = await first.json().catch(() => ({}));
  if (first.ok) return { ...answer, alreadyPaid: true };
  if (first.status !== 402) throw new Error(answer.error ?? `The invoice's page answered ${first.status}.`);
  const client = new x402Client().register("stellar:testnet", new ExactStellarScheme(createEd25519Signer(key.secret(), "stellar:testnet")));
  const http = new x402HTTPClient(client);
  const ask = http.getPaymentRequiredResponse((h) => first.headers.get(h), answer);
  const option = ask.accepts[0];
  const state = /** @type {State} */ (load());
  const no = option ? objection(option, { contract, most, spent: spentToday(state) }) : "It offers no way to pay.";
  if (no) throw new Error(`Not paid. ${no}`);
  // Counted before it is signed: if the answer is lost, or two payments run at once, the limit still holds.
  const entry = { at: Date.now(), units: option.amount };
  save({ ...state, spent: [...(state.spent ?? []).filter((x) => x.at > Date.now() - DAY), entry] });
  const payment = await http.createPaymentPayload({ ...ask, accepts: [option] });
  const res = await fetch(url, { headers: http.encodePaymentSignatureHeader(payment) });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? `The invoice's page answered ${res.status}. Check the invoice before paying again.`);
  return { ...body, paid: fromUnits(option.amount) };
}
