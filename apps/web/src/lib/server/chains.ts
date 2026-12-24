import "server-only";
import { createPublicClient, createWalletClient, http, parseAbi, type Chain, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { arbitrumSepolia, baseSepolia } from "viem/chains";
import { NETWORKS } from "@/lib/config";

/**
 * What the hosted service works on. Testnet only: mainnet payments are settled by services/relayer.
 * Its keys (env HOSTED_STELLAR_SECRET, HOSTED_EVM_KEY) are test keys that hold test money.
 */
export const NET = NETWORKS.testnet;
export const IRIS = "https://iris-api-sandbox.circle.com";
export const STELLAR_DOMAIN = 27;

export type SourceChain = {
  key: "base" | "arbitrum";
  name: string;
  chain: Chain;
  /** Serves eth_getLogs over MAX_RANGE blocks in one call, which Base's own public RPC does not. */
  rpc: string;
  domain: number;
  usdc: Hex;
  transmitter: Hex;
  explorer: string;
};

const TRANSMITTER: Hex = "0xE737e5cEBEEBa77EFE34D4aa090756590b1CE275";

export const CHAINS: SourceChain[] = [
  {
    key: "base",
    name: "Base Sepolia",
    chain: baseSepolia,
    rpc: process.env.HOSTED_BASE_RPC ?? "https://base-sepolia-rpc.publicnode.com",
    domain: 6,
    usdc: "0x036CbD53842c5426634e7929541eC2318f3dCF7e",
    transmitter: TRANSMITTER,
    explorer: "https://sepolia.basescan.org",
  },
  {
    key: "arbitrum",
    name: "Arbitrum Sepolia",
    chain: arbitrumSepolia,
    rpc: process.env.HOSTED_ARBITRUM_RPC ?? "https://arbitrum-sepolia-rpc.publicnode.com",
    domain: 3,
    usdc: "0x75faf114eafb1BDbe2F0316DF893fd58CE46AA4d",
    transmitter: TRANSMITTER,
    explorer: "https://sepolia.arbiscan.io",
  },
];

export const FACTORY_ABI = parseAbi([
  "function depotAddress(bytes32 landfall, uint64 invoiceId, address refundTo) view returns (address)",
  "function flush(bytes32 landfall, uint64 invoiceId, address refundTo, uint256 maxFee, uint32 finality) returns (address depot, uint256 amount)",
  "function maxFeeBpsX100() view returns (uint256)",
  "event DepotFlushed(bytes32 indexed landfall, uint64 indexed invoiceId, address indexed depot, address refundTo, uint256 amount, uint32 finality)",
]);

export const TRANSMITTER_ABI = parseAbi([
  "function receiveMessage(bytes message, bytes attestation) returns (bool)",
  "function usedNonces(bytes32 nonce) view returns (uint256)",
]);

export const reader = (c: SourceChain) => createPublicClient({ chain: c.chain, transport: http(c.rpc, { timeout: 10_000 }) });

export const HOUR = 3_600;
export const DAY = 24 * HOUR;
/** The RPCs above answer for at most 50,000 blocks at a time. */
const MAX_RANGE = 45_000n;
const SAMPLE = 10_000n;
const pace = new Map<string, number>();

/** Block times change (Base went from 2 seconds to 0.2), so windows are given in seconds and the chain says how many blocks that is. */
export async function recentLogs<T>(c: SourceChain, seconds: number, read: (range: { fromBlock: bigint; toBlock: bigint }) => Promise<T[]>): Promise<T[]> {
  const pub = reader(c);
  const head = await pub.getBlock();
  let perBlock = pace.get(c.key);
  if (!perBlock) {
    const past = await pub.getBlock({ blockNumber: head.number - SAMPLE });
    perBlock = Number(head.timestamp - past.timestamp) / Number(SAMPLE);
    pace.set(c.key, perBlock);
  }
  const start = head.number - BigInt(Math.ceil(seconds / perBlock));
  const ranges: Promise<T[]>[] = [];
  for (let from = start; from <= head.number; from += MAX_RANGE) {
    const end = from + MAX_RANGE - 1n;
    ranges.push(read({ fromBlock: from, toBlock: end < head.number ? end : head.number }));
  }
  return (await Promise.all(ranges)).flat();
}

export function hostedEvm(c: SourceChain) {
  const key = process.env.HOSTED_EVM_KEY?.trim();
  if (!key) throw new Error("The hosted service has no EVM key.");
  const account = privateKeyToAccount(key as Hex);
  return { account, wallet: createWalletClient({ account, chain: c.chain, transport: http(c.rpc, { timeout: 10_000 }) }) };
}
