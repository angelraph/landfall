/**
 * Where software pays an invoice with x402. Testnet today. Any standard x402 client for Stellar can pay it.
 * @param {string} contract @param {number} id
 */
export const x402Link = (contract, id) => `${SITE}/api/x402/${contract}/${id}`;

/**
 * The part of the kit that needs nothing installed: addresses to pay to, links to share, and the hosted service that
 * moves a payment along. Works in Node and in browsers.
 */

/** @typedef {"testnet" | "mainnet"} Network */
/** @typedef {{ name: string, id: number, rpc: string, usdc: string }} Chain */
/**
 * @typedef {object} NetworkInfo
 * @property {string} passphrase
 * @property {string} rpc
 * @property {string} usdcIssuer Circle's account for USDC on Stellar.
 * @property {string} accountFactory Opens a Landfall contract for any business.
 * @property {string} operator The hosted service. It can credit payments and return extra money, never withdraw.
 * @property {string} depotFactory Makes every business's deposit addresses.
 * @property {{ contract: string, depotFactory: string } | null} first Landfall's own contract, if it has a factory of its own.
 * @property {Chain[]} chains
 */

/** Every value is a public on-chain address; EVIDENCE.md in the repository has the deployments. */
export const NETWORKS = /** @type {Record<Network, NetworkInfo>} */ ({
  testnet: {
    passphrase: "Test SDF Network ; September 2015",
    rpc: "https://soroban-testnet.stellar.org",
    usdcIssuer: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
    accountFactory: "CAIPV4PN5N5IRYGMV3EP5ADDFBYCLBQ2QB3I3ABXLIXDFPOMRSH4YHWY",
    operator: "GALDTWTV2RR4FMQSB7PBJBP2MBEHPB7NHORKYIMYMFN342OC43JFCUFQ",
    depotFactory: "0x36c4a8354eBf85da3E212BCd071E5fcd34e3876c",
    first: null,
    chains: [
      { name: "Base Sepolia", id: 84532, rpc: "https://sepolia.base.org", usdc: "0x036CbD53842c5426634e7929541eC2318f3dCF7e" },
      { name: "Arbitrum Sepolia", id: 421614, rpc: "https://sepolia-rollup.arbitrum.io/rpc", usdc: "0x75faf114eafb1BDbe2F0316DF893fd58CE46AA4d" },
    ],
  },
  mainnet: {
    passphrase: "Public Global Stellar Network ; September 2015",
    rpc: "https://mainnet.sorobanrpc.com",
    usdcIssuer: "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN",
    accountFactory: "CCOQJD54LHPMHO6EFRISVINI7L6S6EZXFZOGTW5YPO3463DOUW2MDLPH",
    operator: "GDLPQDUFYJJZJCWUOZ3BZWUODD2HVMKLJTFYV2O47UOATNBVQEIVA7GL",
    depotFactory: "0x36c4a8354eBf85da3E212BCd071E5fcd34e3876c",
    first: { contract: "CDQDZ4RISU3XMMEXQGJPZKHQI2WPDEA7IYJQLWDBX2KNF54OWR5K3BBL", depotFactory: "0xcFAC1b7A0ecc27041D9CFBa572182Bf3D62CBd59" },
    chains: [{ name: "Base", id: 8453, rpc: "https://base-rpc.publicnode.com", usdc: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" }],
  },
});

export const SITE = "https://landfall-tau.vercel.app";

// ---------- amounts ----------

/** "12.50" → 125000000n. Stellar USDC has 7 decimals. Throws rather than rounding. @param {string} amount */
export function toUnits(amount) {
  const m = /^(\d+)(?:\.(\d{1,7}))?$/.exec(String(amount).trim());
  if (!m) throw new Error(`Not an amount: ${amount}`);
  return BigInt(m[1]) * 10_000_000n + BigInt((m[2] ?? "").padEnd(7, "0"));
}

/** 125000000n → "12.5" @param {bigint | string | number} units */
export function fromUnits(units) {
  const n = BigInt(units);
  const abs = n < 0n ? -n : n;
  const part = (abs % 10_000_000n).toString().padStart(7, "0").replace(/0+$/, "");
  return `${n < 0n ? "-" : ""}${abs / 10_000_000n}${part ? `.${part}` : ""}`;
}

/**
 * What to ask a payer on another chain to send for an invoice of `units`, as text: "25.01". Circle keeps a small fee on
 * the way (about 0.013% from Base), so this covers it and rounds up to the next cent. Asking for the exact amount would
 * leave the invoice a hair short. Any extra can be sent back.
 * @param {bigint} units
 */
export function amountToSend(units) {
  const withFee = units + (units * 2n) / 10_000n + 1n;
  const cents = (withFee + 99_999n) / 100_000n;
  return `${cents / 100n}.${(cents % 100n).toString().padStart(2, "0")}`;
}
// ---------- addresses ----------

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const VERSION_C = 2 << 3;
const VERSION_W = 22 << 3;

/** @param {Uint8Array} bytes */
function crc16(bytes) {
  let crc = 0;
  for (const b of bytes) {
    crc ^= b << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc;
}

/** The 32 bytes inside a C… address. @param {string} contract */
function contractBytes(contract) {
  if (!/^C[A-Z2-7]{55}$/.test(contract)) throw new Error(`Not a contract address: ${contract}`);
  const raw = new Uint8Array(35);
  let bits = 0;
  let value = 0;
  let at = 0;
  for (const ch of contract) {
    value = ((value << 5) | ALPHABET.indexOf(ch)) & 0xffff;
    bits += 5;
    if (bits >= 8) raw[at++] = (value >>> (bits -= 8)) & 255;
  }
  const crc = crc16(raw.subarray(0, 33));
  if (raw[0] !== VERSION_C || raw[33] !== (crc & 0xff) || raw[34] !== crc >> 8) throw new Error(`Mistyped contract address: ${contract}`);
  return raw.slice(1, 33);
}

/** @param {number | bigint} id */
function invoiceNumber(id) {
  const n = BigInt(id);
  if (n < 1n || n >= 1n << 64n) throw new Error(`Not an invoice number: ${id}`);
  return n;
}

/**
 * The invoice's own Stellar address (W…). A plain USDC transfer to it pays that invoice, with no memo.
 * Worked out offline: it is the contract's address with the invoice number inside (CAP-84).
 * @param {string} contract @param {number | bigint} id
 */
export function wAddress(contract, id) {
  const data = new Uint8Array(43);
  data[0] = VERSION_W;
  data.set(contractBytes(contract), 1);
  new DataView(data.buffer).setBigUint64(33, invoiceNumber(id));
  const crc = crc16(data.subarray(0, 41));
  data[41] = crc & 0xff;
  data[42] = crc >> 8;
  let bits = 0;
  let value = 0;
  let out = "";
  for (const b of data) {
    value = ((value << 8) | b) & 0xffff;
    bits += 8;
    while (bits >= 5) out += ALPHABET[(value >>> (bits -= 5)) & 31];
  }
  return bits ? out + ALPHABET[(value << (5 - bits)) & 31] : out;
}

/** @param {string} hex */
const word = (hex) => hex.replace(/^0x/, "").toLowerCase().padStart(64, "0");

/**
 * The invoice's deposit address on Base or Arbitrum. A plain USDC transfer to it pays that invoice. Read live from the
 * factory, which has the same address on each chain, so the answer is the same on each chain too.
 * `refundTo` is where extra money goes back to; leave it out if the payer is sending from an exchange. Only its shape is
 * checked here, so if someone typed it, check its capitals too (`isAddress` in viem does).
 * @param {string} contract @param {number | bigint} id
 * @param {{ network?: Network, refundTo?: string }} [options]
 */
export async function depositAddress(contract, id, { network = "testnet", refundTo } = {}) {
  const net = NETWORKS[network];
  const first = net.first?.contract === contract ? net.first : null;
  if (refundTo && !/^0x[0-9a-fA-F]{40}$/.test(refundTo)) throw new Error(`Not a 0x address: ${refundTo}`);
  const landfall = Array.from(contractBytes(contract), (b) => b.toString(16).padStart(2, "0")).join("");
  const args = word(invoiceNumber(id).toString(16)) + word(refundTo ?? "0");
  const data = first ? `0x8226e187${args}` : `0xe270170b${landfall}${args}`;
  const r = await fetch(net.chains[0].rpc, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_call", params: [{ to: (first ?? net).depotFactory, data }, "latest"] }),
    signal: AbortSignal.timeout(15_000),
  });
  const { result = "" } = /** @type {{ result?: string }} */ (await r.json());
  if (!/^0x[0-9a-f]{64}$/i.test(result) || /^0x0+$/.test(result)) throw new Error(`${net.chains[0].name} did not answer.`);
  return `0x${result.slice(-40)}`;
}

// ---------- links ----------

/**
 * What the invoice is for. The chain stores only the SHA-256 of these words, and the link carries them after `#`,
 * which browsers never send to a server. Make them with `privateWords`, so nobody can confirm a guess.
 * @typedef {{ from: string, what: string, key?: string }} Words
 */

/**
 * Adds a random key to an invoice's words. Without one, anyone could guess common words and compare hashes with the
 * chain. Keep the result: the link and the check both need the key.
 * @param {{ from: string, what: string }} words @returns {Words}
 */
export function privateWords({ from, what }) {
  const key = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
  return { from: from.trim(), what: what.trim(), key };
}

/** The 32-byte reference to create the invoice with. @param {Words} words */
export async function referenceFor(words) {
  const text = `${words.from.trim()}\n${words.what.trim()}${words.key ? `\n${words.key}` : ""}`;
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
}

/**
 * A page where anyone can pay the invoice.
 * @param {string} contract @param {number | bigint} id @param {{ network?: Network, words?: Words }} [options]
 */
export function payLink(contract, id, { network = "testnet", words } = {}) {
  const hash = words ? `#${new URLSearchParams({ from: words.from.trim(), for: words.what.trim(), ...(words.key ? { k: words.key } : {}) })}` : "";
  return `${SITE}/pay?${new URLSearchParams({ m: contract, id: String(id), net: network })}${hash}`;
}

/**
 * Every way to pay one invoice, ready to show. Ask for `amountToSend` at a deposit address, and the exact amount on Stellar.
 * @param {string} contract @param {number | bigint} id
 * @param {{ network?: Network, refundTo?: string, words?: Words }} [options]
 */
export async function payOptions(contract, id, options = {}) {
  const address = await depositAddress(contract, id, options);
  return {
    link: payLink(contract, id, options),
    stellar: { asset: "USDC", address: wAddress(contract, id) },
    deposit: NETWORKS[options.network ?? "testnet"].chains.map((c) => ({ chain: c.name, chainId: c.id, asset: "USDC", token: c.usdc, address })),
  };
}

// ---------- hosted service ----------

/** @typedef {{ chain: string, stage: "moving" | "approved" | "paid", amount: string, moveTx: string, moveUrl: string, paidTx?: string }} Move */
/** @typedef {{ chain: string, stage: "moving" | "returned", amount: string, startTx: string, arrivedTx?: string, arrivedUrl?: string }} Refund */
/** @typedef {{ status: string, amount: string, received: string, surplus: string, refunded: string, moves: Move[], refunds: Refund[], waiting: string[] }} Progress */

/** @param {string} path @param {unknown} body */
async function post(path, body) {
  const r = await fetch(SITE + path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(65_000),
  });
  const j = /** @type {any} */ (await r.json().catch(() => ({})));
  if (!r.ok) throw new Error(j.error ?? `The service answered ${r.status}.`);
  return j;
}

/**
 * Ask the hosted service to move this invoice's payment forward and say where it is. Safe to call as often as you like.
 * Pass the same `refundTo` you made the deposit address with.
 * @param {string} contract @param {number} id @param {string} [refundTo] @param {{ network?: "testnet" | "mainnet" }} [options] @returns {Promise<Progress>}
 */
export const settle = (contract, id, refundTo, { network = "testnet" } = {}) => post("/api/settle", { network, account: contract, id, refundTo });

/**
 * For demos: a test customer pays this invoice (up to 1.00) with real test USDC on Base Sepolia, plus 0.05 extra.
 * @param {string} contract @param {number} id
 * @returns {Promise<{ chain: string, amount: string, from: string, depositAddress: string, tx: string, url: string }>}
 */
export const demoCustomerPays = (contract, id) => post("/api/try-pay", { account: contract, id });
