import "server-only";
import { keccak_256 } from "@noble/hashes/sha3.js";
import { bytesToHex, erc20Abi, hexToBytes, parseAbiItem, zeroAddress, type Hex } from "viem";
import { FACTORY_ABI, HOUR, TESTNET, reader, recentLogs, type Service, type SourceChain } from "./chains";
import code from "./depot-code.json";
import { contractBytes32 } from "./stellar";

const TRANSFER = parseAbiItem("event Transfer(address indexed from, address indexed to, uint256 value)");
/** The sweep runs every ten minutes, though GitHub sometimes starts it much later. */
const LOOK_BACK = 3 * HOUR;

export type OpenInvoice = { account: string; id: number };
export type Deposit = OpenInvoice & { refundTo: Hex };

type Hasher = ReturnType<typeof keccak_256.create>;
let codeHashed: Hasher | null = null;
/** keccak state after the depot's creation code, which every address needs: hashed once, then copied. */
const afterCode = () => (codeHashed ??= keccak_256.create().update(hexToBytes(code.creationCode as Hex))).clone();

/** DepotFactoryV4.depotAddress, worked out here. `args` is abi.encode(landfall, invoiceId, refundTo). */
const outer = new Uint8Array(85);
outer[0] = 0xff;
outer.set(hexToBytes(TESTNET.net.depot!.factory as Hex), 1);
function addressFor(args: Uint8Array): string {
  outer.set(keccak_256(args), 21);
  outer.set(afterCode().update(args).digest(), 53);
  return bytesToHex(keccak_256(outer).subarray(12));
}
function encode(inv: OpenInvoice): Uint8Array {
  const args = new Uint8Array(96);
  args.set(hexToBytes(contractBytes32(inv.account)));
  new DataView(args.buffer).setBigUint64(56, BigInt(inv.id));
  return args;
}

/**
 * Which of `invoices` have money at the address for payers without a way back (an exchange or app). Two reads for all of
 * them, so it works on mainnet too. Only for businesses DepotFactoryV4 serves.
 */
export async function withMoneyWaiting(s: Service, c: SourceChain, invoices: OpenInvoice[]): Promise<OpenInvoice[]> {
  if (!invoices.length) return [];
  const all = { allowFailure: false, batchSize: 16_384 } as const;
  const addresses = await reader(c).multicall({
    ...all,
    contracts: invoices.map((i) => ({
      address: s.net.depot!.factory as Hex,
      abi: FACTORY_ABI,
      functionName: "depotAddress" as const,
      args: [contractBytes32(i.account), BigInt(i.id), zeroAddress] as const,
    })),
  });
  const balances = await reader(c).multicall({
    ...all,
    contracts: addresses.map((a) => ({ address: c.usdc, abi: erc20Abi, functionName: "balanceOf" as const, args: [a] as const })),
  });
  return invoices.filter((_, i) => balances[i] >= s.minDeposit);
}

/**
 * Money recently sent to a deposit address of one of `invoices`, from the chain alone. An address can't be worked back to
 * its invoice, but it can be tried: a payer's address is made from their own, so each recent sender is tried against each
 * open invoice, as is the address for payers who can't take money back (an exchange). Testnet only: on mainnet far too
 * much USDC moves to read every transfer.
 */
export async function findDeposits(c: SourceChain, invoices: OpenInvoice[], deadline: number): Promise<{ deposits: Deposit[]; missed: number }> {
  if (!invoices.length) return { deposits: [], missed: 0 };
  const probe = encode(invoices[0]);
  const [logs, expected] = await Promise.all([
    recentLogs(c, LOOK_BACK, (range) => reader(c).getLogs({ address: c.usdc, event: TRANSFER, ...range })),
    reader(c).readContract({
      address: TESTNET.net.depot!.factory as Hex,
      abi: FACTORY_ABI,
      functionName: "depotAddress",
      args: [contractBytes32(invoices[0].account), BigInt(invoices[0].id), zeroAddress],
    }),
  ]);
  if (addressFor(probe) !== expected.toLowerCase()) throw new Error("depot-code.json does not match the deployed factory");
  const receivers = new Set<string>();
  const pairs = new Map<string, Hex>();
  for (const { args } of logs) {
    if (!args.from || !args.to || !args.value) continue;
    receivers.add(args.to.toLowerCase());
    pairs.set(`${args.from}${args.to}`.toLowerCase(), args.from);
  }
  const senders = [...pairs].map(([key, from]) => ({ from, bytes: hexToBytes(from), to: key.slice(42) }));
  const deposits: Deposit[] = [];
  for (const [i, inv] of invoices.entries()) {
    if (Date.now() > deadline) return { deposits, missed: invoices.length - i };
    const args = encode(inv);
    if (receivers.has(addressFor(args))) deposits.push({ ...inv, refundTo: zeroAddress });
    for (const s of senders) {
      args.set(s.bytes, 76);
      if (addressFor(args) === s.to) deposits.push({ ...inv, refundTo: s.from });
    }
    await new Promise((r) => setImmediate(r)); // let the other searches run
  }
  return { deposits, missed: 0 };
}
