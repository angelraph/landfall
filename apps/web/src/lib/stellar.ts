/**
 * Live, read-only access to Stellar: Horizon for ledgers, Soroban RPC for the Landfall contract.
 * The heavy SDK is loaded lazily, only by components that read contract state.
 */
import { NETWORKS, type NetworkConfig } from "./config";

export interface LedgerInfo {
  sequence: number;
  closedAt: string;
  txCount: number;
  opCount: number;
  protocol: number;
}

export async function fetchLatestLedger(net: NetworkConfig): Promise<LedgerInfo> {
  const r = await fetch(`${net.horizon}/ledgers?order=desc&limit=1`, { cache: "no-store" });
  if (!r.ok) throw new Error(`horizon ${r.status}`);
  const j = await r.json();
  return toLedger(j._embedded.records[0]);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function toLedger(rec: any): LedgerInfo {
  return {
    sequence: Number(rec.sequence),
    closedAt: rec.closed_at,
    txCount: Number(rec.successful_transaction_count ?? 0),
    opCount: Number(rec.operation_count ?? 0),
    protocol: Number(rec.protocol_version ?? 0),
  };
}

/** Server-sent events stream of new ledgers (≈ every 5 s). Returns a close fn. */
export function streamLedgers(net: NetworkConfig, onLedger: (l: LedgerInfo) => void): () => void {
  if (typeof EventSource === "undefined") return () => {};
  const es = new EventSource(`${net.horizon}/ledgers?cursor=now`);
  es.onmessage = (ev) => {
    try {
      const rec = JSON.parse(ev.data);
      if (rec && rec.sequence) onLedger(toLedger(rec));
    } catch {
      /* heartbeat */
    }
  };
  return () => es.close();
}

export type InvoiceStatus = "Open" | "Partial" | "Paid" | "Overpaid" | "Void";

export interface InvoiceView {
  id: number;
  amount: bigint;
  received: bigint;
  applied: bigint;
  surplus: bigint;
  refunded: bigint;
  due: number;
  reference: string;
  status: InvoiceStatus;
  hasRefundRoute: boolean;
  refundDomain: number;
  createdAt: number;
}

export interface ContractSnapshot {
  nextId: number;
  available: bigint;
  held: bigint;
  unassigned: bigint;
  balance: bigint;
  invoices: InvoiceView[];
  ledger: number;
  owner: string;
}

export interface ContractEvent {
  id: string;
  ledger: number;
  closedAt: string;
  txHash: string;
  name: string;
  data: Record<string, unknown>;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

async function sdk() {
  const [base, rpc] = await Promise.all([
    import("@stellar/stellar-sdk/base"),
    import("@stellar/stellar-sdk/rpc"),
  ]);
  return { base, rpc };
}

/** Public nodes limit how often they are asked. A node's own answer, even a refusal, is a plain object and is kept. */
function withBackup<T extends object>(first: T, backup: T): T {
  return new Proxy(first, {
    get(target, name) {
      const f: Any = Reflect.get(target, name);
      if (typeof f !== "function") return f;
      return async (...args: Any[]) => {
        try {
          return await f.apply(target, args);
        } catch (e) {
          if (!(e instanceof Error)) throw e;
          return (backup as Any)[name](...args);
        }
      };
    },
  });
}

async function makeReader(net: NetworkConfig) {
  const { base, rpc } = await sdk();
  const first = new rpc.Server(net.rpc);
  const server = net.backupRpc ? withBackup(first, new rpc.Server(net.backupRpc)) : first;
  const source = new base.Account(net.readAccount, "0");

  async function call(contractId: string, method: string, ...args: Any[]): Promise<Any> {
    const contract = new base.Contract(contractId);
    const tx = new base.TransactionBuilder(source, {
      fee: "100",
      networkPassphrase: net.passphrase,
    })
      .addOperation(contract.call(method, ...args))
      .setTimeout(30)
      .build();
    const sim: Any = await server.simulateTransaction(tx);
    if (rpc.Api.isSimulationError(sim)) throw new Error(sim.error);
    return base.scValToNative(sim.result.retval);
  }
  return { base, rpc, server, call };
}

/** One read of a contract. `args` gets the SDK, to build its values. */
export async function view(net: NetworkConfig, contractId: string, method: string, args: (base: Any) => Any[] = () => []): Promise<Any> {
  const { base, call } = await makeReader(net);
  return call(contractId, method, ...args(base));
}

function toBig(v: Any): bigint {
  return typeof v === "bigint" ? v : BigInt(v ?? 0);
}

function toStatus(v: Any): InvoiceStatus {
  const s = Array.isArray(v) ? v[0] : v;
  return (typeof s === "string" ? s : "Open") as InvoiceStatus;
}

function hex(b: Any): string {
  if (!b) return "";
  const u = b instanceof Uint8Array ? b : new Uint8Array(b);
  return Array.from(u, (x) => x.toString(16).padStart(2, "0")).join("");
}

function toInvoice(id: number, raw: Any): InvoiceView {
  return {
    id,
    amount: toBig(raw.amount),
    received: toBig(raw.received),
    applied: toBig(raw.applied),
    surplus: toBig(raw.surplus),
    refunded: toBig(raw.refunded),
    due: Number(raw.due ?? 0),
    reference: hex(raw.reference),
    status: toStatus(raw.status),
    hasRefundRoute: Boolean(raw.has_refund_route),
    refundDomain: Number(raw.refund_domain ?? 0),
    createdAt: Number(raw.created_at ?? 0),
  };
}

/**
 * Many invoices in one request, straight from the contract's storage, instead of one call each. Numbers that don't exist
 * are left out.
 */
export async function readInvoicesById(net: NetworkConfig, ids: number[]): Promise<InvoiceView[]> {
  if (!net.landfall) throw new Error("not deployed on this network");
  const { base, server } = await makeReader(net);
  const contract = new base.Contract(net.landfall);
  const found: InvoiceView[] = [];
  // A node answers for at most 200 entries at a time.
  for (let i = 0; i < ids.length; i += 200) {
    const keys = ids.slice(i, i + 200).map((id) =>
      base.xdr.LedgerKey.contractData(
        new base.xdr.LedgerKeyContractData({
          contract: contract.address().toScAddress(),
          key: base.xdr.ScVal.scvVec([base.xdr.ScVal.scvSymbol("Invoice"), base.nativeToScVal(id, { type: "u64" })]),
          durability: base.xdr.ContractDataDurability.persistent,
        }),
      ),
    );
    const { entries }: Any = await server.getLedgerEntries(...keys);
    for (const e of entries) {
      const data: Any = e.val.contractData;
      found.push(toInvoice(Number(base.scValToNative(data.key)[1]), base.scValToNative(data.val)));
    }
  }
  return found.sort((a, b) => b.id - a.id);
}

/** The newest invoices, at most `max`. */
export async function readInvoices(net: NetworkConfig, max: number): Promise<InvoiceView[]> {
  const next = Number(await view(net, net.landfall!, "next_id"));
  return readInvoicesById(net, Array.from({ length: Math.min(max, next - 1) }, (_, i) => next - 1 - i));
}

/** Was this account opened by Landfall? Any other contract could claim that its invoices are paid, or keep the money. */
export async function isGenuine(net: NetworkConfig, account: string): Promise<boolean> {
  if (Object.values(NETWORKS).some((n) => n.id === net.id && n.landfall === account)) return true;
  if (!net.accounts) return false;
  return Boolean(await view(net, net.accounts.factory, "opened_by", (b) => [new b.Address(account).toScVal()]));
}

export async function readContract(net: NetworkConfig, maxInvoices = 200): Promise<ContractSnapshot> {
  if (!net.landfall) throw new Error("not deployed on this network");
  const { base, server, call } = await makeReader(net);
  const id = net.landfall;
  const [nextIdRaw, totals, unassigned, balance, cfg, latest] = await Promise.all([
    call(id, "next_id"),
    call(id, "totals"),
    call(id, "unassigned"),
    call(net.usdc, "balance", new base.Address(id).toScVal()),
    call(id, "config"),
    server.getLatestLedger(),
  ]);
  const nextId = Number(nextIdRaw);
  const ids: number[] = [];
  for (let i = nextId - 1; i >= Math.max(1, nextId - maxInvoices); i--) ids.push(i);
  const invoices = await readInvoicesById(net, ids);
  return {
    nextId,
    available: toBig(totals.available),
    held: toBig(totals.held),
    unassigned: toBig(unassigned),
    balance: toBig(balance),
    invoices,
    ledger: latest.sequence,
    owner: String(cfg.owner),
  };
}

export async function readInvoice(net: NetworkConfig, invoiceId: number): Promise<InvoiceView> {
  if (!net.landfall) throw new Error("not deployed on this network");
  const { base, call } = await makeReader(net);
  const raw = await call(net.landfall, "invoice", base.nativeToScVal(invoiceId, { type: "u64" }));
  return toInvoice(invoiceId, raw);
}

/** The delegated operator, or null when the owner has not set one. */
export async function readOperator(net: NetworkConfig): Promise<string | null> {
  if (!net.landfall) throw new Error("not deployed on this network");
  const { call } = await makeReader(net);
  const op = await call(net.landfall, "operator");
  return op ? String(op) : null;
}

/** Events already read on this page, by contract, and where to go on from. */
const eventsRead = new Map<string, { cursor: string; raw: Any[] }>();

/** Recent Landfall contract events (RPC keeps ~7 days). The first call reads them all, later ones only what is new. */
export async function readEvents(net: NetworkConfig, limit = 25): Promise<ContractEvent[]> {
  if (!net.landfall) return [];
  const { base, server } = await makeReader(net);
  // RPC scans a bounded ledger window per request, so page with the cursor from the deploy ledger.
  const filters = [{ type: "contract" as const, contractIds: [net.landfall] }];
  const key = `${net.id}:${net.landfall}`;
  const before = eventsRead.get(key);
  const raw: Any[] = [...(before?.raw ?? [])];
  let res: Any;
  try {
    res = await server.getEvents(before ? { cursor: before.cursor, filters, limit: 200 } : { startLedger: net.deployLedger, filters, limit: 200 });
  } catch (e) {
    if (before) throw e;
    // Deploy ledger fell out of retention: start from the oldest retained ledger instead.
    const latest = await server.getLatestLedger();
    res = await server.getEvents({ startLedger: Math.max(1, latest.sequence - 100_000), filters, limit: 200 });
  }
  for (let page = 0; page < 40; page++) {
    raw.push(...(res.events ?? []));
    if (!res.cursor || res.latestLedger === undefined) break;
    const cursorLedger = Number(BigInt(res.cursor.split("-")[0]) >> 32n);
    if (cursorLedger >= res.latestLedger) break;
    res = await server.getEvents({ cursor: res.cursor, filters, limit: 200 });
  }
  if (res.cursor) eventsRead.set(key, { cursor: res.cursor, raw });
  const out: ContractEvent[] = raw.map((ev: Any) => {
    let name = "event";
    try {
      name = String(base.scValToNative(ev.topic[0]));
    } catch {}
    let data: Record<string, unknown> = {};
    try {
      const v = base.scValToNative(ev.value);
      data = typeof v === "object" && v !== null ? { ...v } : { value: v };
    } catch {}
    // Indexed fields are topics, not data: invoice id for invoice events, nonce for CCTP.
    if (ev.topic.length > 1) {
      try {
        const t1 = base.scValToNative(ev.topic[1]);
        if (name === "cctp_settled") data.nonce = t1;
        else data.id = t1;
      } catch {}
    }
    return {
      id: ev.id,
      ledger: ev.ledger,
      closedAt: ev.ledgerClosedAt,
      txHash: ev.txHash,
      name,
      data,
    };
  });
  return out.reverse().slice(0, limit);
}

/** USDC has 7 decimals on Stellar. */
export function usdc(v: bigint, dp = 2): string {
  const neg = v < 0n;
  const d = Math.max(0, Math.min(7, dp));
  // Round half-up in integer arithmetic so the carry reaches the whole part (2.99961 → "3.00").
  const unit = 10n ** BigInt(7 - d);
  const r = ((neg ? -v : v) + unit / 2n) / unit;
  const scale = 10n ** BigInt(d);
  const whole = r / scale;
  const f = d > 0 ? "." + (r % scale).toString().padStart(d, "0") : "";
  return `${neg && r > 0n ? "-" : ""}${whole.toLocaleString("en-US")}${f}`;
}

export function eventLabel(name: string): string {
  const map: Record<string, string> = {
    invoice_created: "Invoice created",
    invoice_voided: "Invoice cancelled",
    payment_credited: "Payment received",
    cctp_settled: "Arrived from another network",
    surplus_refunded: "Extra sent back",
    withdrawn: "Withdrawal",
    operator_set: "Matching service changed",
  };
  return map[name] ?? name.replace(/_/g, " ");
}
