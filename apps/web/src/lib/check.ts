/**
 * "I've paid, here is the code." Finds a payment on every network Landfall knows and says, in plain words, whether it is
 * real USDC and whether it reached one of this business's invoices. Everything is read from public nodes in the browser.
 *
 * An invoice's deposit address belongs to that invoice alone, so an old or borrowed payment can't pass as a new one.
 */
import { contractBytes32 } from "./cctp";
import { NETWORKS, depotFor, type DepotChain, type NetworkConfig, type NetworkId } from "./config";
import { readEvents, readInvoice, readInvoices, usdc, type InvoiceView } from "./stellar";

export type Verdict = {
  /** good: it's for you. wait: we can't be sure yet. bad: don't hand anything over. */
  tone: "good" | "wait" | "bad";
  title: string;
  text: string;
  facts: [string, string][];
  url?: string;
  invoice?: number;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
type Transfer = { token: string; genuine: boolean; symbol?: string; from: string; to: string; amount: bigint };
type Found = { net: NetworkConfig; chain: string; url: string; time: string; failed: boolean; transfers: Transfer[]; evm?: DepotChain; muxed?: number };

const TRANSFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const MULTICALL = "0xcA11bde05977b3631167028862bE2a173976CA11";
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const when = (ms: number) => new Date(ms).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-6)}`;

/** The 64-character code inside whatever was pasted: a code, an explorer link, or a message around either. */
export function codeIn(text: string): string | null {
  return /(?:^|[^0-9a-f])(?:0x)?([0-9a-f]{64})(?![0-9a-f])/i.exec(text)?.[1].toLowerCase() ?? null;
}

/** Null means the node answered that there is no such payment. Not answering throws: that is not the same thing. */
async function onEvm(net: NetworkConfig, c: DepotChain, code: string): Promise<Found | null> {
  const { createPublicClient, http, fallback, TransactionReceiptNotFoundError } = await import("viem");
  const client = createPublicClient({ transport: fallback([http(c.rpc), ...(c.id === 8453 ? [http("https://mainnet.base.org")] : [])]) });
  let r: Any;
  try {
    r = await client.getTransactionReceipt({ hash: `0x${code}` });
  } catch (e) {
    if (e instanceof TransactionReceiptNotFoundError) return null;
    throw e;
  }
  const block = await client.getBlock({ blockNumber: r.blockNumber }).catch(() => null);
  const transfers: Transfer[] = r.logs
    .filter((l: Any) => l.topics[0] === TRANSFER && l.topics.length === 3)
    .map((l: Any) => ({
      token: l.address,
      genuine: same(l.address, c.usdc),
      from: `0x${l.topics[1].slice(-40)}`,
      to: `0x${l.topics[2].slice(-40)}`,
      amount: BigInt(l.data === "0x" ? 0 : l.data) * 10n,
    }));
  return { net, evm: c, chain: c.name, url: `${c.explorer}/tx/0x${code}`, time: block ? when(Number(block.timestamp) * 1000) : "", failed: r.status !== "success", transfers };
}

const units = (s: string) => {
  const [w, f = ""] = s.split(".");
  return BigInt(w) * 10_000_000n + BigInt((f + "0000000").slice(0, 7));
};

async function onStellar(net: NetworkConfig, code: string): Promise<Found | null> {
  const t = await fetch(`${net.horizon}/transactions/${code}`);
  if (t.status === 404) return null;
  if (!t.ok) throw new Error("busy");
  const tx: Any = await t.json();
  const ops: Any = await fetch(`${net.horizon}/transactions/${code}/operations?limit=100&include_failed=true`).then((r) => r.json());
  const transfers: Transfer[] = [];
  let muxed: number | undefined;
  for (const op of ops._embedded?.records ?? []) {
    // A contract call lists its token movements; an ordinary payment is one movement itself.
    const moves: Any[] = op.asset_balance_changes ?? (/^(payment|path_payment)/.test(op.type) ? [op] : []);
    for (const m of moves) {
      if (!m.to || !m.amount) continue;
      transfers.push({
        token: m.asset_issuer ?? "XLM",
        symbol: m.asset_code ?? "XLM",
        genuine: m.asset_code === "USDC" && m.asset_issuer === net.usdcIssuer,
        from: m.from ?? "",
        to: m.to,
        amount: units(m.amount),
      });
      if (m.to === net.landfall && m.destination_muxed_id) muxed = Number(m.destination_muxed_id);
    }
  }
  return { net, chain: `Stellar ${net.id === "testnet" ? "test network" : ""}`.trim(), url: `${net.explorer}/tx/${code}`, time: when(Date.parse(tx.created_at)), failed: !tx.successful, transfers, muxed };
}

/** Which of this business's invoices do these deposit addresses belong to? One read for all of them. */
async function depositOwner(f: Found, invoices: InvoiceView[]): Promise<{ id: number; transfer: Transfer } | null> {
  if (!f.net.depot || !f.evm || !invoices.length) return null;
  const depot = depotFor(f.net, f.net.landfall!);
  const { createPublicClient, http, parseAbi, zeroAddress } = await import("viem");
  const client = createPublicClient({ transport: http(f.evm.rpc) });
  // An address is made from the invoice and from where a refund should go: usually the sender, or nobody.
  const refunds = [...new Set([zeroAddress as string, ...f.transfers.map((t) => t.from.toLowerCase())])].slice(0, 6);
  const ask = invoices.flatMap((i) => refunds.map((r) => ({ id: i.id, r })));
  const v4 = parseAbi(["function depotAddress(bytes32 landfall, uint64 invoiceId, address refundTo) view returns (address)"]);
  const v1 = parseAbi(["function depotAddress(uint64 invoiceId, address refundTo) view returns (address)"]);
  const me = `0x${contractBytes32(f.net.landfall!).replace(/^0x/, "")}`;
  const got = (await client.multicall({
    allowFailure: false,
    multicallAddress: MULTICALL,
    contracts: ask.map(({ id, r }) =>
      depot.perAccount
        ? { address: depot.factory, abi: v4, functionName: "depotAddress", args: [me, BigInt(id), r] }
        : { address: depot.factory, abi: v1, functionName: "depotAddress", args: [BigInt(id), r] },
    ) as Any,
  })) as string[];
  for (let i = 0; i < got.length; i++) {
    const transfer = f.transfers.find((t) => same(t.to, got[i])) ?? f.transfers.find((t) => same(t.from, got[i]));
    if (transfer) return { id: ask[i].id, transfer };
  }
  return null;
}

/** Contracts can call themselves anything, so a token's own name proves nothing; it is only shown to explain a fake. */
async function nameOf(f: Found, token: string): Promise<string> {
  if (!f.evm) return "";
  const { createPublicClient, http, parseAbi } = await import("viem");
  const client = createPublicClient({ transport: http(f.evm.rpc) });
  return client
    .readContract({ address: token as `0x${string}`, abi: parseAbi(["function symbol() view returns (string)"]), functionName: "symbol" })
    .then((s) => String(s).slice(0, 20))
    .catch(() => "");
}

const statusLine = (inv: InvoiceView | null) => {
  if (!inv) return "";
  if (inv.status === "Paid") return "It is fully paid.";
  if (inv.status === "Overpaid") return `It is fully paid, with $${usdc(inv.surplus)} extra to send back.`;
  if (inv.status === "Partial") return `So far $${usdc(inv.received)} of $${usdc(inv.amount)} has arrived.`;
  if (inv.status === "Void") return "But that invoice was cancelled, so the money is waiting on your Desk to be matched.";
  return "It is still on its way to your account. That usually takes less than a minute.";
};

/** `chosen` is the network and business the person is looking at. */
export async function checkPayment(text: string, chosen: NetworkConfig): Promise<Verdict> {
  const code = codeIn(text);
  if (!code)
    return {
      tone: "wait",
      title: "That isn't a payment code",
      text: "A payment code has 64 letters and numbers. Ask your customer to open the payment in their app and copy the “transaction hash” or “transaction ID”, or the link to it. A screenshot isn't enough.",
      facts: [],
    };

  const nets = (Object.keys(NETWORKS) as NetworkId[]).map((id) => (id === chosen.id ? chosen : NETWORKS[id]));
  const looks = await Promise.allSettled(nets.flatMap((n) => [onStellar(n, code), ...(n.depot?.chains ?? []).map((c) => onEvm(n, c, code))]));
  const f = looks.flatMap((l) => (l.status === "fulfilled" && l.value ? [l.value] : []))[0];
  if (!f) {
    const unsure = looks.some((l) => l.status === "rejected");
    return unsure
      ? { tone: "wait", title: "We can't tell yet", text: "One of the public networks didn't answer, so we can't say whether this payment exists. Try again in a moment.", facts: [] }
      : {
          tone: "bad",
          title: "We can't find this payment",
          text: "It isn't on Stellar, Base or Arbitrum, so it hasn't reached you. If it was sent seconds ago, wait a minute and check again. If your customer used another network, ask them to contact the app they sent it from. Don't hand anything over until it shows up here.",
          facts: [["Code", short(code)]],
        };
  }

  const facts: [string, string][] = [["Network", f.chain], ...(f.time ? ([["Sent", f.time]] as [string, string][]) : [])];
  const base = { facts, url: f.url };
  if (f.failed) return { ...base, tone: "bad", title: "This payment failed", text: "Your customer tried, but the network rejected it. No money moved. Ask them to send it again." };

  // The other network has other accounts, so nothing found there can be a yes for this one.
  if (f.net.id !== chosen.id)
    return chosen.id === "mainnet"
      ? { ...base, tone: "bad", title: "This is test money", text: "It was sent on a test network, where dollars are free and worth nothing." }
      : { ...base, tone: "wait", title: "You're checking a test account", text: "This payment was made with real money. Choose “Real” at the top of the page, then check it again." };

  // If one payment moves both real and fake dollars to you, the real ones are what counts.
  f.transfers.sort((a, b) => Number(b.genuine) - Number(a.genuine));
  const invoices = f.evm ? await readInvoices(f.net, 100) : [];
  const owner = f.evm ? await depositOwner(f, invoices) : null;
  const direct = f.evm ? null : f.transfers.find((t) => t.to === f.net.landfall);
  const mine = owner?.transfer ?? direct ?? null;

  if (mine && !mine.genuine) {
    const name = mine.symbol ?? (await nameOf(f, mine.token));
    facts.push(["Token", name || "Unknown"], ["Its maker", short(mine.token)]);
    return {
      ...base,
      tone: "bad",
      title: /usdc/i.test(name) ? "This is fake money" : "This isn't USDC",
      text: /usdc/i.test(name)
        ? "It calls itself USDC, but Circle, the company behind USDC, didn't make it. Anyone can make a token with that name. It is worth nothing, and it doesn't count towards your invoice."
        : "Something was sent, but it isn't USDC, so it doesn't count towards your invoice.",
    };
  }

  if (mine) {
    let id: number | undefined = owner?.id ?? f.muxed;
    // Paid through a contract call: the invoice is in the contract's own event, which nodes keep for about a week.
    if (id === undefined) {
      const e = (await readEvents(f.net, 200).catch(() => [])).find((x) => x.txHash === code && x.name === "payment_credited");
      if (e) id = Number(e.data.id);
    }
    facts.push(["Amount", `$${usdc(mine.amount)}`]);
    const inv = id === undefined ? null : await readInvoice(f.net, id).catch(() => null);
    if (id === undefined || !inv)
      return { ...base, tone: "good", title: "This money is real, and it reached your account", text: "It didn't say which invoice it is for. Open your Desk to see it there." };
    facts.push(["Invoice", String(id)]);
    const test = f.net.id === "testnet";
    return {
      ...base,
      tone: "good",
      invoice: id,
      title: `${test ? "This payment arrived" : "This money is real"}. It paid invoice ${id}.`,
      text: `${statusLine(inv)}${test ? " This is your test account, so the dollars have no value." : ""}`,
    };
  }

  const sent = f.transfers.find((t) => t.genuine);
  if (!sent) return { ...base, tone: "bad", title: "No USDC in this payment", text: "The code is real, but no USDC moved to you in it. Ask your customer to check what they sent." };
  facts.push(["Amount", `$${usdc(sent.amount)}`], ["Sent to", short(sent.to)]);
  return {
    ...base,
    tone: "bad",
    title: "This money didn't go to you",
    text: `The payment exists, but it went to an address that doesn't belong to any of your invoices. It may be an old payment, or one made to somebody else.`,
  };
}
