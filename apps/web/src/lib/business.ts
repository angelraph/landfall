"use client";

/**
 * Businesses opened on this site, on Stellar's testnet, so anyone can use Landfall without a wallet. The owner is
 * either a passkey (the device keeps the key and asks for a fingerprint, face or PIN) or a quick test key kept in this
 * browser's storage. Both only ever control test money.
 */
import { NETWORKS } from "./config";
import { choosePasskey, createPasskey, credentialHash, openPasskeyAccount, type Passkey } from "./passkey";
import { view } from "./stellar";
import { signAndSend } from "./wallet";

export type Business = {
  name: string;
  /** Its own Landfall contract (C…). */
  account: string;
  /** The owner's account on Stellar: C… for a passkey, G… for a test key. */
  owner: string;
  passkey?: Passkey;
  secret?: string;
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

function forget(account: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify(myBusinesses().filter((x) => x.account !== account)));
  } catch {
    /* storage blocked: there is nothing to forget */
  }
}

/** Ask the test network's faucet to open an account. It is sometimes busy, so try a few times. */
export async function fund(address: string) {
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

export type Protection = "passkey" | "test-key";

/** Open a business: an account for its owner, then its own Landfall contract through the public factory. */
export async function openBusiness(name: string, protection: Protection, onStage: (s: "account" | "contract") => void) {
  const net = NETWORKS.testnet;
  onStage("account");
  let owner: string;
  let keys: Pick<Business, "passkey" | "secret">;
  if (protection === "passkey") {
    const made = await createPasskey(name);
    owner = (await openPasskeyAccount(made)).owner;
    keys = { passkey: { id: made.id } };
  } else {
    const { Keypair } = await import("@stellar/stellar-sdk/base");
    const key = Keypair.random();
    owner = key.publicKey();
    await fund(owner);
    keys = { secret: key.secret() };
  }
  // Remembered before the contract exists, because signing looks the owner's key up here.
  onStage("contract");
  const account = String(await view(net, net.accounts!.factory, "address_of", (b) => [new b.Address(owner).toScVal()]));
  const business: Business = { name, account, owner, ...keys };
  remember(business);
  try {
    const { hash } = await signAndSend(net, owner, net.accounts!.factory, "open", (b) => [
      new b.Address(owner).toScVal(),
      new b.Address(net.accounts!.operator).toScVal(),
    ]);
    return { business, hash };
  } catch (e) {
    forget(account);
    throw e;
  }
}

/** Find the business a passkey already owns. Works on any device the passkey is synced to: nothing is looked up but the chain. */
export async function signInWithPasskey(): Promise<Business> {
  const net = NETWORKS.testnet;
  const passkey = await choosePasskey();
  const id = await credentialHash(passkey);
  const owner = String(await view(net, net.accounts!.passkeys, "address_of", (b) => [b.xdr.ScVal.scvBytes(id)]));
  const account = String(await view(net, net.accounts!.factory, "address_of", (b) => [new b.Address(owner).toScVal()]));
  const opened = await view(net, net.accounts!.factory, "opened_by", (b) => [new b.Address(account).toScVal()]);
  if (!opened) throw new Error("This passkey has no business yet. Open one first.");
  const business: Business = { name: businessFor(account)?.name ?? "My business", account, owner, passkey };
  remember(business);
  return business;
}