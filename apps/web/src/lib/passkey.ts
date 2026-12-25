"use client";

/**
 * Passkeys: the fingerprint, face or PIN a device already uses, instead of a wallet. The device holds the key;
 * contracts/passkey-account checks its signature on Stellar.
 */
import { NETWORKS, type NetworkConfig } from "./config";

export type Passkey = { id: string };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

/** Order of the P-256 curve. */
const N = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n;

const random = (n: number) => crypto.getRandomValues(new Uint8Array(n));
const b64url = (b: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(b)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
const unb64url = (s: string) => Uint8Array.from(atob(s.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));

export const passkeysWork = () => typeof window !== "undefined" && !!window.PublicKeyCredential && window.isSecureContext;

function explain(e: unknown): Error {
  const name = (e as { name?: string })?.name;
  if (name === "NotAllowedError") return new Error("The fingerprint or face check was closed or timed out. Nothing was done.");
  if (name === "NotSupportedError" || name === "ConstraintError") return new Error("This device can't make a passkey. Use the quick test key instead.");
  return e instanceof Error ? e : new Error(String(e));
}

/** A WebAuthn signature is DER; Stellar wants r ‖ s with the low form of s. */
function rawSignature(der: Uint8Array): Uint8Array {
  let at = 2;
  const int = () => {
    const len = der[at + 1];
    const v = der.slice(at + 2, at + 2 + len);
    at += 2 + len;
    return v.reduce((n, b) => (n << 8n) | BigInt(b), 0n);
  };
  const r = int();
  let s = int();
  if (s > N / 2n) s = N - s;
  const hex = r.toString(16).padStart(64, "0") + s.toString(16).padStart(64, "0");
  return Uint8Array.from(hex.match(/../g)!, (h) => parseInt(h, 16));
}

/** Ask the device to make a passkey. */
export async function createPasskey(name: string): Promise<Passkey & { publicKey: Uint8Array }> {
  try {
    const c = (await navigator.credentials.create({
      publicKey: {
        challenge: random(32),
        rp: { name: "Landfall", id: window.location.hostname },
        user: { id: random(16), name, displayName: name },
        pubKeyCredParams: [{ type: "public-key", alg: -7 }],
        authenticatorSelection: { residentKey: "required", userVerification: "required" },
        attestation: "none",
      },
    })) as PublicKeyCredential;
    const spki = (c.response as AuthenticatorAttestationResponse).getPublicKey();
    const publicKey = spki ? new Uint8Array(spki).slice(-65) : null;
    if (!publicKey || publicKey[0] !== 4) throw new Error("This passkey uses a key type Stellar can't check. Use the quick test key instead.");
    return { id: b64url(c.rawId), publicKey };
  } catch (e) {
    throw explain(e);
  }
}

/** Ask the device to approve `payload`. Without a passkey id, the person picks one. */
async function assert(payload: Uint8Array<ArrayBuffer>, id?: string) {
  try {
    const c = (await navigator.credentials.get({
      publicKey: {
        challenge: payload,
        rpId: window.location.hostname,
        userVerification: "required",
        allowCredentials: id ? [{ type: "public-key", id: unb64url(id) }] : [],
      },
    })) as PublicKeyCredential;
    return { id: b64url(c.rawId), response: c.response as AuthenticatorAssertionResponse };
  } catch (e) {
    throw explain(e);
  }
}

/** Which passkey does the person want to use? */
export const choosePasskey = async (): Promise<Passkey> => ({ id: (await assert(random(32))).id });

/** The id the passkey factory uses: the SHA-256 of the passkey's own id. */
export const credentialHash = async (p: Passkey) => new Uint8Array(await crypto.subtle.digest("SHA-256", unb64url(p.id)));

async function sendToRelay(func: string, auth: string[]): Promise<{ hash: string; value: string | null }> {
  const r = await fetch("/api/relay", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ func, auth }) });
  const j = (await r.json().catch(() => ({}))) as { hash?: string; value?: string | null; error?: string };
  if (!r.ok || !j.hash) throw new Error(j.error ?? "The service did not answer. Please try again.");
  return { hash: j.hash, value: j.value ?? null };
}

/** Make a call as the passkey's account. The device approves exactly this call; the site only pays its fee. */
export async function callWithPasskey(
  net: NetworkConfig,
  passkey: Passkey | null,
  owner: string | null,
  contractId: string,
  method: string,
  args: (base: Any) => Any[],
  onApprove?: () => void,
  onSend?: () => void,
): Promise<{ hash: string; value: Any }> {
  const [base, rpc] = await Promise.all([import("@stellar/stellar-sdk/base"), import("@stellar/stellar-sdk/rpc")]);
  const server = new rpc.Server(net.rpc);
  const tx = new base.TransactionBuilder(new base.Account(net.readAccount, "0"), { fee: "100", networkPassphrase: net.passphrase })
    .addOperation(new base.Contract(contractId).call(method, ...args(base)))
    .setTimeout(60)
    .build();
  const sim: Any = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Error(sim.error);
  const until = sim.latestLedger + 60; // about five minutes
  const auth: string[] = [];
  for (const entry of sim.result?.auth ?? []) {
    if (!passkey || base.inspectAuthEntry(entry).address !== owner) throw new Error("This call needs someone else's approval.");
    onApprove?.();
    const signed: Any = await base.authorizeEntry(
      entry,
      async (_preimage: Any, payload: Uint8Array) => {
        const { response } = await assert(new Uint8Array(payload), passkey.id);
        const field = (k: string, v: Uint8Array) => new base.xdr.ScMapEntry({ key: base.xdr.ScVal.scvSymbol(k), val: base.xdr.ScVal.scvBytes(v) });
        return {
          signatureScVal: base.xdr.ScVal.scvMap([
            field("authenticator_data", new Uint8Array(response.authenticatorData)),
            field("client_data", new Uint8Array(response.clientDataJSON)),
            field("signature", rawSignature(new Uint8Array(response.signature))),
          ]),
        };
      },
      until,
      net.passphrase,
    );
    auth.push(signed.toXDR("base64"));
  }
  onSend?.();
  const { hash, value } = await sendToRelay((tx.operations[0] as Any).func.toXDR("base64"), auth);
  return { hash, value: value ? base.scValToNative(base.xdr.ScVal.fromXDR(value, "base64")) : null };
}

/** Open the passkey's account on Stellar, and make sure it answers to this passkey and no other. */
export async function openPasskeyAccount(p: Passkey & { publicKey: Uint8Array }): Promise<{ owner: string; hash: string }> {
  const net = NETWORKS.testnet;
  const id = await credentialHash(p);
  const { hash, value } = await callWithPasskey(net, null, null, net.accounts!.passkeys!, "open", (b) => [
    b.xdr.ScVal.scvBytes(id),
    b.xdr.ScVal.scvBytes(p.publicKey),
  ]);
  const owner = String(value);
  const { view } = await import("./stellar");
  const key = new Uint8Array(await view(net, owner, "public_key"));
  if (key.length !== 65 || key.some((b, i) => b !== p.publicKey[i])) throw new Error("This account belongs to another passkey. Please try again.");
  return { owner, hash };
}
