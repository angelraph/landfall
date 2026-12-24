"use client";

/**
 * Trial businesses: a testnet account made in this browser, so anyone can try Landfall without a wallet.
 * The key is kept in this browser's storage and signs here. It only ever controls test money on Stellar's testnet.
 */
import { NETWORKS } from "./config";
import { signAndSend, type TxStep } from "./wallet";

export type Business = {
  name: string;
  /** Its own Landfall contract (C…). */
  account: string;
  /** The owner's Stellar account (G…) and test key. */
  owner: string;
  secret: string;
};

const KEY = "landfall.businesses";

export function myBusinesses(): Business[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export const businessFor = (account: string | null) => myBusinesses().find((b) => b.account === account) ?? null;

function remember(b: Business) {
  try {
    localStorage.setItem(KEY, JSON.stringify([b, ...myBusinesses().filter((x) => x.account !== b.account)].slice(0, 20)));
  } catch {
    /* storage blocked: the business lasts for this visit */
  }
}

/** Ask the test network's faucet to open an account. It is sometimes busy, so try a few times. */
async function fund(address: string) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(`${NETWORKS.testnet.horizon.replace("horizon-testnet", "friendbot")}?addr=${address}`);
      if (r.ok) return;
    } catch {
      /* try again below */
    }
    if (i >= 3) throw new Error("Stellar's test faucet is busy. Please try again in a minute.");
    await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
  }
}

/** Open a business: a funded test account, then its own Landfall contract through the public factory. */
export async function openBusiness(name: string, onStage: (s: "account" | "contract") => void, onStep?: (s: TxStep) => void) {
  const net = NETWORKS.testnet;
  const { Keypair } = await import("@stellar/stellar-sdk/base");
  const key = Keypair.random();
  const owner = key.publicKey();
  onStage("account");
  await fund(owner);
  onStage("contract");
  const { hash, value } = await signAndSend(
    net,
    owner,
    net.accounts!.factory,
    "open",
    (b) => [new b.Address(owner).toScVal(), new b.Address(net.accounts!.operator).toScVal()],
    onStep,
    key.secret(),
  );
  const business: Business = { name, account: String(value), owner, secret: key.secret() };
  remember(business);
  return { business, hash };
}
