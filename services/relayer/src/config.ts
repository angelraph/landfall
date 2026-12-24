import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Chain, Hex } from "viem";
import { arbitrum, arbitrumSepolia, base, baseSepolia, sepolia } from "viem/chains";

/**
 * Every address below is Circle's own (CCTP v2) or Landfall's, and was checked on-chain on 23 Dec 2026.
 * Pick the network with LANDFALL_NETWORK=testnet|mainnet (default testnet).
 */
export type EvmChain = {
  key: string;
  name: string;
  chain: Chain;
  rpc: string;
  explorer: string;
  /** CCTP domain. */
  domain: number;
  usdc: Hex;
  tokenMessenger: Hex;
  messageTransmitter: Hex;
  /** Max block range one eth_getLogs call may span on this RPC. */
  logRange: bigint;
  /** How far back to look on a cold start. */
  startBack: bigint;
};

export type Network = {
  name: "testnet" | "mainnet";
  stellar: {
    rpc: string;
    passphrase: string;
    explorer: string;
    domain: number;
    landfall: string;
    usdcSac: string;
    transmitter: string;
    /** stellar-cli identity that submits settlements (anyone may). */
    submitter: string;
    /** stellar-cli identity of the operator (attribute, refunds) and its address. */
    operator: string;
    operatorAddress: string;
  };
  evm: EvmChain[];
  /** The first EVM chain: Base. Scripts use it unless LANDFALL_EVM names another. */
  base: EvmChain;
  iris: string;
  evmKeyFile: string;
};

const SRC = dirname(fileURLToPath(import.meta.url));
/** Contract ids written by deployments (src/deployments.json), so mainnet needs no code change. */
const DEPLOYED: Record<string, { landfall?: string; operatorAddress?: string }> = existsSync(join(SRC, "deployments.json"))
  ? JSON.parse(readFileSync(join(SRC, "deployments.json"), "utf8"))
  : {};

/** Keys live outside the repository. */
export const KEY_DIR = process.env.LANDFALL_KEY_DIR ?? join(homedir(), ".config", "landfall");
export const EVM_KEY_FILE = join(KEY_DIR, "base-sepolia.key");

const TESTNET_TM: Hex = "0x8FE6B999Dc680CcFDD5Bf7EB0974218be2542DAA";
const TESTNET_MT: Hex = "0xE737e5cEBEEBa77EFE34D4aa090756590b1CE275";
const MAINNET_TM: Hex = "0x28b5a0e9C621a5BadaA536219b3a228C8168cf5d";
const MAINNET_MT: Hex = "0x81D40F21F12A8F0E3252Bccb954D722d4c464B64";

const testnetEvm: EvmChain[] = [
  {
    key: "base-sepolia",
    name: "Base Sepolia",
    chain: baseSepolia,
    rpc: process.env.BASE_SEPOLIA_RPC ?? "https://sepolia.base.org",
    explorer: "https://sepolia.basescan.org",
    domain: 6,
    usdc: "0x036CbD53842c5426634e7929541eC2318f3dCF7e",
    tokenMessenger: TESTNET_TM,
    messageTransmitter: TESTNET_MT,
    logRange: 199n, // Base's public RPC caps eth_getLogs at 200 blocks
    startBack: 1500n,
  },
  {
    key: "arbitrum-sepolia",
    name: "Arbitrum Sepolia",
    chain: arbitrumSepolia,
    rpc: process.env.ARBITRUM_SEPOLIA_RPC ?? "https://sepolia-rollup.arbitrum.io/rpc",
    explorer: "https://sepolia.arbiscan.io",
    domain: 3,
    usdc: "0x75faf114eafb1BDbe2F0316DF893fd58CE46AA4d",
    tokenMessenger: TESTNET_TM,
    messageTransmitter: TESTNET_MT,
    logRange: 2000n,
    startBack: 12000n,
  },
  {
    key: "ethereum-sepolia",
    name: "Ethereum Sepolia",
    chain: sepolia,
    rpc: process.env.ETHEREUM_SEPOLIA_RPC ?? "https://ethereum-sepolia-rpc.publicnode.com",
    explorer: "https://sepolia.etherscan.io",
    domain: 0,
    usdc: "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238",
    tokenMessenger: TESTNET_TM,
    messageTransmitter: TESTNET_MT,
    logRange: 500n,
    startBack: 300n,
  },
];

const mainnetEvm: EvmChain[] = [
  {
    key: "base",
    name: "Base",
    chain: base,
    // mainnet.base.org rate-limits eth_getLogs (HTTP 429), so the default is a public node that serves it.
    rpc: process.env.BASE_RPC ?? "https://base-rpc.publicnode.com",
    explorer: "https://basescan.org",
    domain: 6,
    usdc: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
    tokenMessenger: MAINNET_TM,
    messageTransmitter: MAINNET_MT,
    logRange: 199n,
    startBack: 1500n,
  },
  {
    key: "arbitrum",
    name: "Arbitrum One",
    chain: arbitrum,
    rpc: process.env.ARBITRUM_RPC ?? "https://arb1.arbitrum.io/rpc",
    explorer: "https://arbiscan.io",
    domain: 3,
    usdc: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831",
    tokenMessenger: MAINNET_TM,
    messageTransmitter: MAINNET_MT,
    logRange: 2000n,
    startBack: 12000n,
  },
];

export const TESTNET: Network = {
  name: "testnet",
  stellar: {
    rpc: "https://soroban-testnet.stellar.org",
    passphrase: "Test SDF Network ; September 2015",
    explorer: "https://stellar.expert/explorer/testnet",
    domain: 27,
    landfall: process.env.LANDFALL_CONTRACT ?? "CCUW74VFMZNN52XYMT6GFK24S5FATTFRKSRM2M4FUK5YWZUJRTPYM4SO",
    usdcSac: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
    transmitter: "CBJ6MTCKKZG73PMDZCJMSFRD7DQEMI4FKDH7CGDSV4W6FHCRBCQAVVJY",
    submitter: process.env.LANDFALL_SUBMITTER ?? "landfall-payer",
    operator: process.env.LANDFALL_OPERATOR ?? "landfall-deployer",
    operatorAddress: process.env.LANDFALL_OPERATOR_ADDRESS ?? "GDBPIZC56HO7UHI3JPSGREXGVRADC4RRBWEO7AJ4C2V6VJK2ARYNBXVW",
  },
  evm: testnetEvm,
  base: testnetEvm[0],
  iris: "https://iris-api-sandbox.circle.com",
  evmKeyFile: EVM_KEY_FILE,
};

export const MAINNET: Network = {
  name: "mainnet",
  stellar: {
    rpc: process.env.STELLAR_MAINNET_RPC ?? "https://mainnet.sorobanrpc.com",
    passphrase: "Public Global Stellar Network ; September 2015",
    explorer: "https://stellar.expert/explorer/public",
    domain: 27,
    landfall: process.env.LANDFALL_CONTRACT ?? DEPLOYED.mainnet?.landfall ?? "",
    usdcSac: "CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75",
    transmitter: "CACMENFFJPJMSDAJQLX4R7K3SFZIW2LJSE3R2UMLGSWHFHS353FVXAZV",
    submitter: process.env.LANDFALL_SUBMITTER ?? "landfall-main-ops",
    operator: process.env.LANDFALL_OPERATOR ?? "landfall-main-ops",
    operatorAddress:
      process.env.LANDFALL_OPERATOR_ADDRESS ?? DEPLOYED.mainnet?.operatorAddress ?? "GDLPQDUFYJJZJCWUOZ3BZWUODD2HVMKLJTFYV2O47UOATNBVQEIVA7GL",
  },
  evm: mainnetEvm,
  base: mainnetEvm[0],
  iris: "https://iris-api.circle.com",
  evmKeyFile: join(KEY_DIR, "evm-mainnet.key"),
};

export const NET: Network = process.env.LANDFALL_NETWORK === "mainnet" ? MAINNET : TESTNET;
if (!NET.stellar.landfall) throw new Error(`No Landfall contract for ${NET.name} yet (src/deployments.json or LANDFALL_CONTRACT).`);

/** The EVM chain a one-off script acts on: LANDFALL_EVM=<key>, else Base. */
export const EVM: EvmChain = NET.evm.find((c) => c.key === process.env.LANDFALL_EVM) ?? NET.base;
export const evmByDomain = (domain: number) => NET.evm.find((c) => c.domain === domain);
