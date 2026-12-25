"use client";

/**
 * Businesses opened on this site. With test money, anyone can open one without a wallet: the owner is either a passkey
 * (the device keeps the key and asks for a fingerprint, face or PIN) or a quick test key kept in this browser's storage.
 * With real money the owner is always the person's own Stellar wallet, and this browser only remembers the name.
 */
import { NETWORKS, type NetworkConfig, type NetworkId } from "./config";
import { choosePasskey, createPasskey, credentialHash, openPasskeyAccount, type Passkey } from "./passkey";
import { view } from "./stellar";
import { connectExtension, costOf, signAndSend } from "./wallet";

export type Business = {
  name: string;
  /** Its own Landfall contract (C…). */
  account: string;
  /** The owner's account on Stellar: C… for a passkey, G… for a test key. */
  owner: string;
  passkey?: Passkey;
  secret?: string;
  /** Left out for the test network. */
  net?: NetworkId;
};

const KEY = "landfall.businesses";

function everyBusiness(): Business[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export const myBusinesses = (network: NetworkId = "testnet") => everyBusiness().filter((b) => (b.net ?? "testnet") === network);
export const businessFor = (account: string | null) => everyBusiness().find((b) => b.account === account) ?? null;

function remember(b: Business) {
  try {
    localStorage.setItem(KEY, JSON.stringify([b, ...everyBusiness().filter((x) => x.account !== b.account)].slice(0, 20)));
  } catch {
    /* storage blocked: the business lasts for this visit */
  }
}

function forget(account: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify(everyBusiness().filter((x) => x.account !== account)));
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

const openArgs = (net: NetworkConfig, owner: string) => (b: typeof import("@stellar/stellar-sdk/base")) => [
  new b.Address(owner).toScVal(),
  new b.Address(net.accounts!.operator).toScVal(),
];

export type WalletAccount = { owner: string; account: string; opened: boolean; /** The most it can cost to open, in stroops. */ cost: bigint };

/** Asks for the visitor's own Stellar wallet and looks up its Landfall account. Nothing is signed or sent. */
export async function lookUpWallet(net: NetworkConfig): Promise<WalletAccount> {
  const owner = await connectExtension(net);
  const factory = net.accounts!.factory;
  const account = String(await view(net, factory, "address_of", (b) => [new b.Address(owner).toScVal()]));
  const opened = Boolean(await view(net, factory, "opened_by", (b) => [new b.Address(account).toScVal()]));
  return { owner, account, opened, cost: opened ? 0n : await costOf(net, owner, factory, "open", openArgs(net, owner)) };
}

/** Opens the wallet's own Landfall account, or returns to the one it has. The wallet pays the network and is the owner. */
export async function openWithWallet(net: NetworkConfig, name: string, w: WalletAccount): Promise<Business> {
  if (!w.opened) await signAndSend(net, w.owner, net.accounts!.factory, "open", openArgs(net, w.owner));
  const business: Business = { name: name.trim() || (businessFor(w.account)?.name ?? "My business"), account: w.account, owner: w.owner, net: net.id };
  remember(business);
  return business;
}

/** Find the business a passkey already owns. Works on any device the passkey is synced to: nothing is looked up but the chain. */
export async function signInWithPasskey(): Promise<Business> {
  const net = NETWORKS.testnet;
  const passkey = await choosePasskey();
  const id = await credentialHash(passkey);
  const owner = String(await view(net, net.accounts!.passkeys!, "address_of", (b) => [b.xdr.ScVal.scvBytes(id)]));
  const account = String(await view(net, net.accounts!.factory, "address_of", (b) => [new b.Address(owner).toScVal()]));
  const opened = await view(net, net.accounts!.factory, "opened_by", (b) => [new b.Address(account).toScVal()]);
  if (!opened) throw new Error("This passkey has no business yet. Open one first.");
  const business: Business = { name: businessFor(account)?.name ?? "My business", account, owner, passkey };
  remember(business);
  return business;
}