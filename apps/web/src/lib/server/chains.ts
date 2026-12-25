import "server-only";
import { createPublicClient, createWalletClient, http, parseAbi, type Chain, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { Server } from "@stellar/stellar-sdk/rpc";
import { arbitrumSepolia, base, baseSepolia } from "viem/chains";
import { NETWORKS, type NetworkConfig, type NetworkId } from "@/lib/config";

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

const TEST_CHAINS: SourceChain[] = [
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

const MAIN_CHAINS: SourceChain[] = [
  {
    key: "base",
    name: "Base",
    chain: base,
    rpc: process.env.MAINNET_BASE_RPC ?? "https://base-rpc.publicnode.com",
    domain: 6,
    usdc: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
    transmitter: "0x81D40F21F12A8F0E3252Bccb954D722d4c464B64",
    explorer: "https://basescan.org",
  },
];

/**
 * One network the hosted service works on, with its own keys. Everything that moves money takes one of these, so test
 * and real money can't be mixed up. The demo customer, x402 and the fee relay use TESTNET by name and nothing else.
 */
export type Service = {
  net: NetworkConfig;
  iris: string;
  chains: SourceChain[];
  rpc: Server;
  /** Environment variables that hold the keys. Neither key can withdraw a business's money. */
  keys: { stellar: string; evm: string };
  /** What to offer on top of the resource fee, in stroops. */
  fee: string;
  /** Calls that need no authority are spread over accounts the test faucet opens. On mainnet the operator sends them. */
  senders: number;
  /** Smaller deposits (6 decimals) wait for more: moving them costs the service more than they are worth. */
  minDeposit: bigint;
  /** Ledgers to read per request for USDC's events. Mainnet USDC is too busy for more. */
  eventStep: number;
};

export const TESTNET: Service = {
  net: NETWORKS.testnet,
  iris: "https://iris-api-sandbox.circle.com",
  chains: TEST_CHAINS,
  rpc: new Server(NETWORKS.testnet.rpc),
  keys: { stellar: "HOSTED_STELLAR_SECRET", evm: "HOSTED_EVM_KEY" },
  fee: "1000000",
  senders: 12,
  minDeposit: 10_000n,
  eventStep: 10_000,
};
export const MAINNET: Service = {
  net: NETWORKS.mainnet,
  iris: "https://iris-api.circle.com",
  chains: MAIN_CHAINS,
  rpc: new Server(process.env.MAINNET_STELLAR_RPC ?? NETWORKS.mainnet.rpc),
  keys: { stellar: "MAINNET_OPERATOR_SECRET", evm: "MAINNET_EVM_GAS_KEY" },
  fee: "10000",
  senders: 0,
  minDeposit: 100_000n,
  eventStep: 2_000,
};
export const serviceFor = (network: NetworkId) => (network === "mainnet" ? MAINNET : TESTNET);
export const hasKeys = (s: Service) => !!process.env[s.keys.stellar] && !!process.env[s.keys.evm];

/** DepotFactoryV4, which serves every business. The project's own mainnet contract uses the first factory: the same calls without `landfall`. */
export const FACTORY_ABI = parseAbi([
  "function depotAddress(bytes32 landfall, uint64 invoiceId, address refundTo) view returns (address)",
  "function flush(bytes32 landfall, uint64 invoiceId, address refundTo, uint256 maxFee, uint32 finality) returns (address depot, uint256 amount)",
  "function maxFeeBpsX100() view returns (uint256)",
  "event DepotFlushed(bytes32 indexed landfall, uint64 indexed invoiceId, address indexed depot, address refundTo, uint256 amount, uint32 finality)",
]);

export const FIRST_FACTORY_ABI = parseAbi([
  "function depotAddress(uint64 invoiceId, address refundTo) view returns (address)",
  "function flush(uint64 invoiceId, address refundTo, uint256 maxFee, uint32 finality) returns (address depot, uint256 amount)",
  "event DepotFlushed(uint64 indexed invoiceId, address indexed depot, address indexed refundTo, uint256 amount, uint32 finality)",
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
  let perBlock = pace.get(c.name);
  if (!perBlock) {
    const past = await pub.getBlock({ blockNumber: head.number - SAMPLE });
    perBlock = Number(head.timestamp - past.timestamp) / Number(SAMPLE);
    pace.set(c.name, perBlock);
  }
  const start = head.number - BigInt(Math.ceil(seconds / perBlock));
  const ranges: Promise<T[]>[] = [];
  for (let from = start; from <= head.number; from += MAX_RANGE) {
    const end = from + MAX_RANGE - 1n;
    ranges.push(read({ fromBlock: from, toBlock: end < head.number ? end : head.number }));
  }
  return (await Promise.all(ranges)).flat();
}

export function hostedEvm(s: Service, c: SourceChain) {
  const key = process.env[s.keys.evm]?.trim();
  if (!key) throw new Error("The hosted service has no EVM key.");
  const account = privateKeyToAccount(key as Hex);
  return { account, wallet: createWalletClient({ account, chain: c.chain, transport: http(c.rpc, { timeout: 10_000 }) }) };
}
