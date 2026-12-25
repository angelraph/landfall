/**
 * Attempts to take money out of the live Landfall contract on mainnet, which holds real USDC.
 *
 * Each one is a real contract call, run by a public Stellar node against the contract's current state with signatures
 * enforced (`authMode: "enforce"`), and never submitted. The attacker is given more than they would have: a call "from" an
 * account counts as signed by it, so the operator and owner attempts show what a stolen key could do.
 */
import { NETWORKS } from "./config";

const net = NETWORKS.mainnet;
const BACKUP_NODE = "https://rpc.lightsail.network/";
/** The flush of the first real payment from Base: its Circle message has already been used once. */
const USED_MESSAGE = "https://iris-api.circle.com/v2/messages/6?transactionHash=0x72655ce31d39104716a8ce911f69ee65a9009efe0bee43cbacb4674ee3f20101";

const REASONS: Record<number, string> = {
  4: "That payment was already used.",
  5: "No money arrived to match that claim.",
  6: "That is more than the business has earned.",
  8: "There is no extra money to send.",
  15: "That account isn't allowed to do this.",
  16: "Circle's contract rejected the message.",
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
/** `thief` is a new smart account: unlike a new G account it can hold USDC at once, so it isn't refused for that reason. */
type Ctx = { b: Any; me: string; thief: string; owner: string; available: bigint; circle: () => Promise<{ message: string; attestation: string }> };
type Call = { from: string; method: string; args: Any[] };
export type Attempt = {
  key: string;
  who: string;
  title: string;
  detail: string;
  /** The last one is honest, to show that the check doesn't simply refuse everything. */
  honest?: boolean;
  call: (c: Ctx) => Promise<Call> | Call;
};
export type Outcome = { refused: boolean; reason: string; raw: string; method: string };

const i128 = (b: Any, v: bigint) => b.nativeToScVal(v, { type: "i128" });
const u64 = (b: Any, v: number) => b.nativeToScVal(v, { type: "u64" });
const addr = (b: Any, a: string) => new b.Address(a).toScVal();
const bytes = (b: Any, hex: string) => {
  const h = hex.replace(/^0x/, "");
  return b.nativeToScVal(Uint8Array.from({ length: h.length / 2 }, (_, i) => parseInt(h.slice(i * 2, i * 2 + 2), 16)), { type: "bytes" });
};
const THOUSAND = 10_000_000_000n;

export const ATTEMPTS: Attempt[] = [
  {
    key: "stranger",
    who: "A stranger",
    title: "Withdraw everything",
    detail: "You, with a brand new account, ask for all the money.",
    call: ({ b, me, thief, available }) => ({ from: me, method: "withdraw", args: [addr(b, thief), i128(b, available)] }),
  },
  {
    key: "service",
    who: "Landfall itself",
    title: "Withdraw it with our own service's key",
    detail: "Suppose our server is hacked, or we turn out to be thieves.",
    call: ({ b, thief, available }) => ({ from: net.operator, method: "withdraw", args: [addr(b, thief), i128(b, available)] }),
  },
  {
    key: "takeover",
    who: "Landfall itself",
    title: "Make ourselves the owner",
    detail: "Our service's key tries to take over the account.",
    call: ({ b }) => ({ from: net.operator, method: "set_owner", args: [addr(b, net.operator)] }),
  },
  {
    key: "invent",
    who: "Landfall itself",
    title: "Mark a payment that never came",
    detail: "Our service claims that $1,000 arrived for invoice 1.",
    call: ({ b }) => ({
      from: net.operator,
      method: "attribute",
      args: [addr(b, net.operator), u64(b, 1), i128(b, THOUSAND), bytes(b, "ab".repeat(32))],
    }),
  },
  {
    key: "refund",
    who: "Landfall itself",
    title: "“Refund” money nobody overpaid",
    detail: "Our service sends itself a $1 refund on an invoice with nothing extra.",
    call: ({ b, thief }) => ({ from: net.operator, method: "refund_stellar", args: [addr(b, net.operator), u64(b, 1), addr(b, thief), i128(b, 10_000_000n)] }),
  },
  {
    key: "replay",
    who: "A stranger",
    title: "Use a real payment twice",
    detail: "You deliver Circle's message for the first real payment again.",
    call: async ({ b, me, circle }) => {
      const m = await circle();
      return { from: me, method: "settle_cctp", args: [bytes(b, m.message), bytes(b, m.attestation)] };
    },
  },
  {
    key: "greedy",
    who: "The owner",
    title: "Take more than was earned",
    detail: "Even the owner asks for one cent more than their invoices brought in.",
    call: ({ b, owner, available }) => ({ from: owner, method: "withdraw", args: [addr(b, owner), i128(b, available + 100_000n)] }),
  },
  {
    key: "honest",
    who: "The owner",
    title: "Withdraw their own money",
    detail: "An honest request, to show the contract doesn't just say no to everything.",
    honest: true,
    call: ({ b, owner, available }) => ({ from: owner, method: "withdraw", args: [addr(b, owner), i128(b, available)] }),
  },
];

async function simulate(b: Any, { from, method, args }: Call, auth?: Any[]): Promise<Any> {
  const func = b.xdr.HostFunction.hostFunctionTypeInvokeContract(
    new b.xdr.InvokeContractArgs({ contractAddress: new b.Address(net.landfall!).toScAddress(), functionName: method, args }),
  );
  const tx = new b.TransactionBuilder(new b.Account(from, "0"), { fee: "100", networkPassphrase: net.passphrase })
    .addOperation(b.Operation.invokeHostFunction({ func, auth: auth ?? [] }))
    .setTimeout(60)
    .build();
  const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "simulateTransaction", params: { transaction: tx.toXDR(), ...(auth ? { authMode: "enforce" } : {}) } });
  // Public nodes turn visitors away when they are busy, so there is a second one.
  for (const node of [net.rpc, BACKUP_NODE]) {
    try {
      const r = await fetch(node, { method: "POST", headers: { "content-type": "application/json" }, body });
      const j = await r.json();
      if (j.result) return j.result;
    } catch {
      /* busy or unreachable: ask the next one */
    }
  }
  throw new Error("Stellar's public nodes are busy. Try again in a moment.");
}

/** Runs a call with only the caller's own signature. Any other signature it needs is missing, as it would be for them. */
async function asCaller(b: Any, call: Call): Promise<Any> {
  // Without `auth` the node lists the signatures a call needs, and still applies every other rule.
  const need = await simulate(b, call);
  if (need.error) return need;
  const own = ((need.results?.[0]?.auth ?? []) as string[])
    .map((x) => b.xdr.SorobanAuthorizationEntry.fromXDR(x, "base64"))
    .filter((e: Any) => e.credentials.type === "sorobanCredentialsSourceAccount");
  return simulate(b, call, own);
}
let ready: Promise<Ctx> | null = null;
/** Reads who owns the contract and how much is there. */
export function prepare(): Promise<Ctx> {
  ready ??= (async () => {
    const b: Any = await import("@stellar/stellar-sdk/base");
    const read = async (method: string) => {
      const r = await simulate(b, { from: net.readAccount, method, args: [] });
      return b.scValToNative(b.xdr.ScVal.fromXDR(r.results[0].xdr, "base64"));
    };
    const [cfg, totals] = await Promise.all([read("config"), read("totals")]);
    let message: Promise<{ message: string; attestation: string }> | null = null;
    return {
      b,
      me: b.Keypair.random().publicKey(),
      thief: b.StrKey.encodeContract(crypto.getRandomValues(new Uint8Array(32))),
      owner: String(cfg.owner),
      available: BigInt(totals.available),
      circle: () =>
        (message ??= fetch(USED_MESSAGE)
          .then((r) => r.json())
          .then((j) => j.messages[0])),
    };
  })();
  ready.catch(() => (ready = null));
  return ready;
}

export async function attempt(a: Attempt): Promise<Outcome> {
  const c = await prepare();
  const call = await a.call(c);
  const r = await asCaller(c.b, call);
  const raw = String(r.error ?? "").split("\n")[0].slice(0, 160);
  // Only the contract's own answer counts as a refusal: anything else is a fault in the test.
  const code = /Error\(Contract, #(\d+)\)/.exec(raw);
  const auth = /Error\(Auth, InvalidAction\)/.test(raw);
  if (r.error && !code && !auth) throw new Error(raw);
  if (!r.error) return { refused: false, reason: a.honest ? "Allowed. Nothing was sent: we only asked." : "It would have gone through.", raw: "success", method: call.method };
  const reason = auth
    ? "Only the owner can do this, and the owner didn't approve it."
    : a.key === "replay"
      ? "Circle's contract has already used this message."
      : (REASONS[Number(code![1])] ?? "The contract refused.");
  return { refused: true, reason, raw, method: call.method };
}
