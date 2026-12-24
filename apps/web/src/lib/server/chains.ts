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
  /** Serves eth_getLogs over `lookback` blocks in one call, which Base's own public RPC does not. */
  rpc: string;
  domain: number;
  usdc: Hex;
  transmitter: Hex;
  explorer: string;
  /** How far back a payment is looked for: about a day on Base, about 3 hours on Arbitrum. */
  lookback: bigint;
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
    lookback: 43_000n,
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
    lookback: 45_000n,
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

export function hostedEvm(c: SourceChain) {
  const key = process.env.HOSTED_EVM_KEY?.trim();
  if (!key) throw new Error("The hosted service has no EVM key.");
  const account = privateKeyToAccount(key as Hex);
  return { account, wallet: createWalletClient({ account, chain: c.chain, transport: http(c.rpc, { timeout: 10_000 }) }) };
}
