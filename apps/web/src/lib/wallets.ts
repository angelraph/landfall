"use client";

/**
 * Every Stellar wallet Landfall can connect to, behind one shape. Each one only has to say its address and sign a
 * transaction. Their code is loaded when the chooser opens, so no page waits for it.
 *
 * What each wallet returns is checked in wallet.ts: it must be the transaction we built, signed by the right account.
 */
import { SITE_URL, type NetworkConfig } from "./config";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

export const VARIAL = "Varial (formerly Freighter)";
/** A public ID from dashboard.walletconnect.com, tied to our address. Without it, phone wallet apps are left out. */
const WALLETCONNECT_ID = process.env.NEXT_PUBLIC_WALLETCONNECT_ID ?? "";

export type WalletId = "varial" | "phone" | "lobstr" | "xbull" | "albedo" | "hana" | "rabet" | "klever" | "onekey" | "bitget";
export type Wallet = {
  id: WalletId;
  name: string;
  note: string;
  url: string;
  /** Opens in a window of its own, which browsers only allow straight after a tap. */
  opensWindow?: boolean;
  /** Load what a tap will need. */
  prepare?: () => Promise<unknown>;
  connect: (net: NetworkConfig, showCode: (uri: string) => void) => Promise<string>;
  sign: (net: NetworkConfig, xdr: string, address: string) => Promise<string>;
};

export const onPhone = () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
/** The browser inside Varial's phone app. It connects through WalletConnect, and can't open other wallets' windows. */
export const insideVarialApp = () => (window as Any).stellar?.platform === "mobile";
/**
 * Links that open a wallet app on a phone and hand it the connection code. The addresses are the ones each wallet
 * registered with WalletConnect. Varial drops any link without its full address, `wc-redirect` included, and says nothing.
 */
const withCode = (link: string, uri: string) => (uri ? `${link}/wc?uri=${encodeURIComponent(uri)}` : link);
export const varialAppLink = (uri = "") => withCode("freighterwallet://wc-redirect", uri);
export const lobstrAppLink = (uri = "") => withCode("https://lobstr.co/uni/wc", uri);
/** What Varial calls the network in its own settings. */
export const appNetwork = (net: NetworkConfig) => (net.id === "mainnet" ? "Main Net" : "Test Net");

let looking: Promise<boolean> | null = null;
let missed = false;

/**
 * Finds the Varial extension. Chrome puts extensions to sleep, and waking one can take many seconds on a busy computer
 * (8.7 seconds measured with Varial 5.55). The wallet's own library stops after two and reports no wallet, so we ask it
 * directly, more than once, and wait. Pages call this early, so the wallet is awake before it's needed.
 */
export function findVarial(): Promise<boolean> {
  looking ??= new Promise<boolean>((resolve) => {
    const finish = (found: boolean) => {
      clearInterval(again);
      clearTimeout(limit);
      window.removeEventListener("message", heard);
      missed = !found;
      if (!found) looking = null; // the next try starts afresh
      resolve(found);
    };
    const heard = (e: MessageEvent) => {
      if (e.source === window && e.data?.source === "FREIGHTER_EXTERNAL_MSG_RESPONSE" && e.data.isConnected === true) finish(true);
    };
    const ask = () =>
      window.postMessage({ source: "FREIGHTER_EXTERNAL_MSG_REQUEST", messageId: Date.now() + Math.random(), type: "REQUEST_CONNECTION_STATUS" }, window.location.origin);
    window.addEventListener("message", heard);
    const again = setInterval(ask, 1000);
    // Phones rarely have extensions, and a wallet that missed a long wait is most likely not there.
    const limit = setTimeout(() => finish(false), onPhone() || missed ? 6_000 : 20_000);
    ask();
  });
  return looking;
}

/** What a wallet said went wrong, in words. Wallets throw errors, plain objects and strings. */
export function reasonOf(e: unknown): string {
  const m = typeof e === "string" ? e : ((e as Any)?.error?.message ?? (e as Any)?.message ?? (e as Any)?.ext ?? "");
  if (/reject|declin|denied|cancel|closed|no elements/i.test(m)) return "You closed the request, so nothing was sent.";
  if (m) return String(m).slice(0, 200);
  const code = (e as Any)?.code ?? (e as Any)?.name;
  return `The wallet didn't complete the request, and didn't say why${code ? ` (code ${code})` : ""}. Nothing was sent.`;
}

/**
 * Runs a wallet that opens its own window. Both libraries wait forever when the browser blocks that window or the person
 * closes it, so we watch the window ourselves.
 */
function withWindow<T>(name: string, start: () => Promise<T>): Promise<T> {
  const open = window.open;
  let popup: Window | null | undefined;
  window.open = (...a: Parameters<typeof window.open>) => (popup = open.apply(window, a));
  let work: Promise<T>;
  try {
    work = start();
  } finally {
    window.open = open;
  }
  if (popup === null) return Promise.reject(new Error(`Your browser blocked the ${name} window. Allow pop-ups for this site, then try again.`));
  if (!popup) return work; // the wallet's extension answered, with no window
  const w = popup;
  return new Promise<T>((resolve, reject) => {
    const watch = setInterval(() => {
      if (!w.closed) return;
      clearInterval(watch);
      // The answer can arrive just as the window closes.
      setTimeout(() => reject(new Error("The wallet window was closed.")), 1500);
    }, 500);
    work.then(resolve, reject).finally(() => clearInterval(watch));
  });
}

/** Loaded before the tap, because a window opened after a wait would be blocked. */
let XBull: Any;
let albedo: Any;
async function xbull<T>(run: (bridge: Any) => Promise<T>): Promise<T> {
  const bridge = new XBull();
  try {
    return await withWindow("xBull", () => run(bridge));
  } finally {
    bridge.closeConnections();
  }
}

/** Wallets that put themselves on the page. They are listed only when they're there. */
const injected = (id: WalletId, name: string, url: string, find: () => Any, connect: (w: Any) => Promise<string>, sign: (w: Any, xdr: string, net: NetworkConfig, address: string) => Promise<string>) => ({
  find,
  wallet: {
    id,
    name,
    note: "Found in this browser",
    url,
    connect: () => connect(find()),
    sign: (net: NetworkConfig, xdr: string, address: string) => sign(find(), xdr, net, address),
  } satisfies Wallet,
});
const signedXdr = (r: Any): string => (typeof r === "string" ? r : (r?.signedTxXdr ?? r?.xdr));
const opts = (net: NetworkConfig, address: string) => ({ networkPassphrase: net.passphrase, address });
const INJECTED = [
  injected("hana", "Hana", "https://hanawallet.io", () => (window as Any).hanaWallet?.stellar, (w) => w.getPublicKey(), async (w, xdr, net, address) =>
    signedXdr(await w.signTransaction({ xdr, accountToSign: address, networkPassphrase: net.passphrase }))),
  injected("rabet", "Rabet", "https://rabet.io", () => (window as Any).rabet, async (w) => (await w.connect()).publicKey, async (w, xdr, net) => signedXdr(await w.sign(xdr, net.id))),
  injected("klever", "Klever", "https://klever.io", () => (window as Any).kleverWallet?.stellar, async (w) => {
    const r = await w.getAddress();
    return typeof r === "string" ? r : r.address;
  }, async (w, xdr, net, address) => signedXdr(await w.signTransaction(xdr, opts(net, address)))),
  injected("onekey", "OneKey", "https://onekey.so", () => (window as Any).$onekey?.stellar, (w) => w.getPublicKey(), async (w, xdr, net, address) => signedXdr(await w.signTransaction(xdr, opts(net, address)))),
  injected("bitget", "Bitget Wallet", "https://web3.bitget.com", () => (window as Any).bitkeep?.stellar, (w) => w.connect(), async (w, xdr, net, address) => signedXdr(await w.signTransaction(xdr, opts(net, address)))),
];

const varial: Wallet = {
  id: "varial",
  name: VARIAL,
  note: "The browser extension",
  url: "https://varialwallet.com",
  async connect(net) {
    const [f, found] = await Promise.all([import("@stellar/varial-sdk"), findVarial()]);
    if (!found) throw new Error(`${VARIAL} didn't answer. Check that it's installed and switched on in this browser profile, reload the page, then try again.`);
    const acc = await f.requestAccess();
    if (acc.error) throw acc.error;
    const n = await f.getNetwork();
    if (!n.error && n.networkPassphrase && n.networkPassphrase !== net.passphrase) throw new Error(`Switch your wallet to ${net.label} and try again.`);
    return acc.address;
  },
  async sign(net, xdr, address) {
    const f = await import("@stellar/varial-sdk");
    const r = await f.signTransaction(xdr, { networkPassphrase: net.passphrase, address });
    if (r.error) throw r.error;
    return r.signedTxXdr;
  },
};

const lobstr: Wallet = {
  id: "lobstr",
  name: "LOBSTR",
  note: "The browser extension",
  url: "https://lobstr.co",
  async connect() {
    const l = await import("@lobstrco/signer-extension-api");
    if (!(await l.isConnected())) throw new Error("LOBSTR's extension didn't answer. Check that it's installed in this browser, reload the page, then try again.");
    return l.getPublicKey();
  },
  sign: async (_net, xdr) => (await import("@lobstrco/signer-extension-api")).signTransaction(xdr),
};

const xbullWallet: Wallet = {
  id: "xbull",
  name: "xBull",
  note: "Opens as a web page. Nothing to install",
  url: "https://wallet.xbull.app",
  opensWindow: true,
  prepare: async () => (XBull ??= (await import("@creit.tech/xbull-wallet-connect")).xBullWalletConnect),
  connect: () => xbull((b) => b.connect()),
  sign: (net, xdr, address) => xbull((b) => b.sign({ xdr, publicKey: address, network: net.passphrase })),
};

const albedoWallet: Wallet = {
  id: "albedo",
  name: "Albedo",
  note: "Opens as a web page. Nothing to install",
  url: "https://albedo.link",
  opensWindow: true,
  prepare: async () => {
    if (albedo) return;
    const m: Any = await import("@albedo-link/intent");
    albedo = m.default?.publicKey ? m.default : m.default.default;
  },
  connect: async () => ((await withWindow("Albedo", () => albedo.publicKey({}))) as Any).pubkey,
  sign: async (net, xdr, address) =>
    ((await withWindow("Albedo", () => albedo.tx({ xdr, pubkey: address, network: net.id === "mainnet" ? "public" : "testnet" }))) as Any).signed_envelope_xdr,
};

let client: Promise<Any> | null = null;
const wcClient = () =>
  (client ??= import("@walletconnect/sign-client").then(({ SignClient }) =>
    SignClient.init({
      projectId: WALLETCONNECT_ID,
      metadata: { name: "Landfall", description: "Send an invoice and get paid in USDC", url: SITE_URL, icons: [`${SITE_URL}/icon.svg`] },
    }),
  ).catch((e) => {
    client = null;
    throw e;
  }));
const SIGN = "stellar_signXDR";
const chainOf = (net: NetworkConfig) => (net.id === "mainnet" ? "stellar:pubnet" : "stellar:testnet");
const CHAINS = ["stellar:pubnet", "stellar:testnet"];
let topic = "";
let peer = "";
/** The app that connected, to open it again for a signature. */
export const phoneApp = () => (/lobstr/i.test(peer) ? { name: "LOBSTR", link: lobstrAppLink() } : { name: "Varial", link: varialAppLink() });

/**
 * Phones cut a page's connection while another app is in front, and the library doesn't notice for a while. So when the
 * person comes back we open a new one, which brings the wallet's answer. Closing first matters: the library ignores a
 * restart while an attempt of its own is stuck.
 */
async function whileAway<T>(c: Any, answer: Promise<T>): Promise<T> {
  const relay = c.core.relayer;
  let again: ReturnType<typeof setTimeout> | undefined;
  let tries = 0;
  const reopen = async () => {
    if (document.visibilityState !== "visible") return;
    again = setTimeout(reopen, 8_000 + 4_000 * tries++);
    await Promise.race([relay.transportClose(), new Promise((r) => setTimeout(r, 3_000))]).catch(() => {});
    await relay.transportOpen().catch(() => {});
  };
  const back = () => {
    clearTimeout(again);
    tries = 0;
    void reopen();
  };
  document.addEventListener("visibilitychange", back);
  try {
    return await answer;
  } finally {
    clearTimeout(again);
    document.removeEventListener("visibilitychange", back);
  }
}

/**
 * Asks the app to sign, and believes only the app's own answer. The library also gives up when the relay is slow to say
 * it got the request, which happens whenever a phone stays in the wallet for a minute. The app has the request by then,
 * and its signature still arrives. So after a sending error we keep listening for the answer itself.
 */
function askApp(c: Any, net: NetworkConfig, xdr: string): Promise<Any> {
  return new Promise((resolve, reject) => {
    let patience = Infinity;
    const end = (settle: () => void) => {
      clearInterval(wait);
      c.core.history.off("history_updated", answered);
      settle();
    };
    const answered = (r: Any) => {
      if (r.topic !== topic || r.request?.params?.request?.params?.xdr !== xdr || !r.response) return;
      end(() => (r.response.error ? reject(r.response.error) : resolve(r.response.result)));
    };
    c.core.history.on("history_updated", answered);
    // Counted only while the person is on this page, not while they are in the wallet.
    const wait = setInterval(() => {
      if (document.visibilityState === "visible" && --patience <= 0) end(() => reject(new Error("Your wallet app's answer didn't arrive, so nothing was sent. Try again.")));
    }, 1000);
    c.request({ topic, chainId: chainOf(net), request: { method: SIGN, params: { xdr } } }).then(
      (r: Any) => end(() => resolve(r)),
      (e: Any) => {
        if (typeof e?.code === "number") end(() => reject(e)); // the app itself said no
        else patience = 30;
      },
    );
  });
}

const phone: Wallet = {
  id: "phone",
  name: "A wallet app on your phone",
  note: "Varial or LOBSTR",
  url: "https://varialwallet.com",
  prepare: wcClient,
  async connect(net, showCode) {
    const c = await wcClient();
    const accountIn = (s: Any): string | undefined => (s.namespaces.stellar?.accounts as string[] | undefined)?.find((a) => a.startsWith(`${chainOf(net)}:`));
    // A wallet that is already connected is used once. Being asked again means it was the wrong account, so start afresh.
    const known = c.session.getAll().find((s: Any) => s.topic !== topic && s.expiry * 1000 > Date.now() + 600_000 && accountIn(s));
    const leave = (t: string) => void c.disconnect({ topic: t, reason: { code: 6000, message: "User disconnected." } }).catch(() => {});
    if (!known && topic) leave(topic);
    let session = known;
    if (!session) {
      // Both networks are offered: asked for only one, Varial on the other shows a short notice and never answers us.
      const { uri, approval } = await c.connect({ optionalNamespaces: { stellar: { methods: [SIGN], chains: CHAINS, events: [] } } });
      if (uri) showCode(uri);
      session = await whileAway(c, approval());
    }
    const account = accountIn(session);
    if (!account) {
      leave(session.topic);
      throw new Error(`Your wallet app is on ${net.id === "mainnet" ? "Test Net" : "Main Net"}. Switch it to ${appNetwork(net)} in the app's settings, then try again.`);
    }
    topic = session.topic;
    peer = session.peer.metadata.name;
    return account.split(":")[2];
  },
  async sign(net, xdr) {
    const c = await wcClient();
    const signed = (await whileAway<Any>(c, askApp(c, net, xdr)))?.signedXDR;
    if (!signed) throw new Error("Your wallet app answered without a signature, so nothing was sent. Try again.");
    return signed;
  },
};

/** The wallets to offer on this device, best fit first. */
export function walletsHere(): Wallet[] {
  const app = WALLETCONNECT_ID ? [phone] : [];
  if (insideVarialApp()) return app;
  const present = INJECTED.filter((i) => i.find()).map((i) => i.wallet);
  return onPhone() ? [...app, ...present, xbullWallet, albedoWallet] : [varial, lobstr, ...present, xbullWallet, albedoWallet, ...app];
}

/** What the chooser is asked to do. The component in wallet-dialog.tsx answers. */
export type WalletRequest =
  | { kind: "choose"; net: NetworkConfig; expected?: string; resolve: (c: { wallet: Wallet; address: string }) => void; reject: (e: Error) => void }
  | { kind: "approve"; wallet: Wallet; go: () => Promise<string>; resolve: (xdr: string) => void; reject: (e: Error) => void };
let show: ((r: WalletRequest) => void) | null = null;
export function onWalletRequest(handler: (r: WalletRequest) => void): () => void {
  show = handler;
  return () => {
    if (show === handler) show = null;
  };
}
export const requestWallet = (r: WalletRequest) => (show ? show(r) : r.reject(new Error("The page is still loading. Try again in a moment.")));
