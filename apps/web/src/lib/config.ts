/**
 * Network configuration. Every value here is a real, public on-chain address.
 * Circle CCTP addresses come from developers.circle.com/cctp/references/stellar-contracts.
 */

export type NetworkId = "testnet" | "mainnet";

export interface NetworkConfig {
  id: NetworkId;
  label: string;
  horizon: string;
  rpc: string;
  /** Another public node, asked when the first doesn't answer. For reads only. */
  backupRpc: string | null;
  passphrase: string;
  explorer: string;
  /** Landfall contract on this network; null until deployed. */
  landfall: string | null;
  /** Ledger the contract was deployed in (event scans start here). */
  deployLedger: number;
  /** An existing account used only as the source for read-only simulations. */
  readAccount: string;
  /** The Landfall relayer's account: the operator an owner can authorise on Desk. */
  operator: string;
  /** USDC's Stellar Asset Contract. */
  usdc: string;
  /** Circle's classic issuer account for the same USDC (wallet links need it). */
  usdcIssuer: string;
  cctp: {
    domain: number;
    messageTransmitter: string;
    tokenMessengerMinter: string;
    forwarder: string;
  };
  /**
   * Per-invoice deposit addresses (contracts/evm-depot). The factory has the same address on every chain,
   * so each invoice's deposit address is identical on all of them. `live` = factory deployed there.
   * `factory` is DepotFactoryV4, which serves every business. `ownFactory` is the first factory, which serves only the
   * project's own contract, where that contract's addresses still come from it. Use `depotFor` to pick.
   */
  depot: { factory: string; ownFactory: string | null; chains: DepotChain[] } | null;
  /**
   * Lets any business open its own Landfall contract (contracts/landfall-factory). `operator` is the hosted
   * service that credits payments for it: it can never withdraw, and the owner can remove it.
   * `passkeys` opens accounts controlled by a fingerprint or face (contracts/passkey-factory).
   */
  accounts: { factory: string; operator: string; passkeys: string | null } | null;
  /** Pays an invoice with an x402 payment in one transaction (contracts/agent-pay). */
  agentPay: string | null;
  /** The anchor that turns USDC into a bank payment (SEP-24). Stellar's public test anchor: no real bank is behind it. */
  anchor: string | null;
}

export type DepotChain = { id: number; name: string; short: string; rpc: string; usdc: string; explorer: string; live: boolean };

export const NETWORKS: Record<NetworkId, NetworkConfig> = {
  testnet: {
    id: "testnet",
    label: "Testnet",
    horizon: "https://horizon-testnet.stellar.org",
    rpc: "https://soroban-testnet.stellar.org",
    backupRpc: null,
    passphrase: "Test SDF Network ; September 2015",
    explorer: "https://stellar.expert/explorer/testnet",
    landfall: "CCUW74VFMZNN52XYMT6GFK24S5FATTFRKSRM2M4FUK5YWZUJRTPYM4SO",
    deployLedger: 6250791,
    readAccount: "GDBPIZC56HO7UHI3JPSGREXGVRADC4RRBWEO7AJ4C2V6VJK2ARYNBXVW",
    operator: "GALDTWTV2RR4FMQSB7PBJBP2MBEHPB7NHORKYIMYMFN342OC43JFCUFQ",
    usdc: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
    usdcIssuer: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
    cctp: {
      domain: 27,
      messageTransmitter: "CBJ6MTCKKZG73PMDZCJMSFRD7DQEMI4FKDH7CGDSV4W6FHCRBCQAVVJY",
      tokenMessengerMinter: "CDNG7HXAPBWICI2E3AUBP3YZWZELJLYSB6F5CC7WLDTLTHVM74SLRTHP",
      forwarder: "CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ",
    },
    depot: {
      factory: "0x36c4a8354eBf85da3E212BCd071E5fcd34e3876c",
      ownFactory: null,
      chains: [
        { id: 84532, name: "Base Sepolia", short: "Base", rpc: "https://sepolia.base.org", usdc: "0x036CbD53842c5426634e7929541eC2318f3dCF7e", explorer: "https://sepolia.basescan.org", live: true },
        { id: 421614, name: "Arbitrum Sepolia", short: "Arbitrum", rpc: "https://sepolia-rollup.arbitrum.io/rpc", usdc: "0x75faf114eafb1BDbe2F0316DF893fd58CE46AA4d", explorer: "https://sepolia.arbiscan.io", live: true },
        { id: 11155111, name: "Ethereum Sepolia", short: "Ethereum", rpc: "https://ethereum-sepolia-rpc.publicnode.com", usdc: "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238", explorer: "https://sepolia.etherscan.io", live: false },
      ],
    },
    accounts: {
      factory: "CAIPV4PN5N5IRYGMV3EP5ADDFBYCLBQ2QB3I3ABXLIXDFPOMRSH4YHWY",
      operator: "GALDTWTV2RR4FMQSB7PBJBP2MBEHPB7NHORKYIMYMFN342OC43JFCUFQ",
      passkeys: "CDZ5F3P5MQRGIHQVME5ZCIVVZX3WDIU72EHXEBXQI6BHE6KV4AQAGIIR",
    },
    agentPay: "CDSI7CYC4NXRPDUHRMREKUNUBBXNIHKJ5T7WURAMTFACF4N7VH3YO6CT",
    anchor: "testanchor.stellar.org",
  },
  mainnet: {
    id: "mainnet",
    label: "Mainnet",
    horizon: "https://horizon.stellar.org",
    rpc: "https://mainnet.sorobanrpc.com",
    backupRpc: "https://rpc.lightsail.network",
    passphrase: "Public Global Stellar Network ; September 2015",
    explorer: "https://stellar.expert/explorer/public",
    landfall: "CDQDZ4RISU3XMMEXQGJPZKHQI2WPDEA7IYJQLWDBX2KNF54OWR5K3BBL",
    deployLedger: 66161909,
    readAccount: "GDLPQDUFYJJZJCWUOZ3BZWUODD2HVMKLJTFYV2O47UOATNBVQEIVA7GL",
    operator: "GDLPQDUFYJJZJCWUOZ3BZWUODD2HVMKLJTFYV2O47UOATNBVQEIVA7GL",
    usdc: "CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75",
    usdcIssuer: "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN",
    cctp: {
      domain: 27,
      messageTransmitter: "CACMENFFJPJMSDAJQLX4R7K3SFZIW2LJSE3R2UMLGSWHFHS353FVXAZV",
      tokenMessengerMinter: "CAE2G5Z77UP7GYPYGFOWFGW7C7J6I4YP2AFGSADRKQY62SYUFLPNFTXL",
      forwarder: "CBZL2IH7F6BIDAA3WBNXYKIXSATJGMSW7K5P5MJ6STX5RXN47TZJDF5T",
    },
    depot: {
      factory: "0x36c4a8354eBf85da3E212BCd071E5fcd34e3876c",
      ownFactory: "0xcFAC1b7A0ecc27041D9CFBa572182Bf3D62CBd59",
      chains: [
        { id: 8453, name: "Base", short: "Base", rpc: "https://base-rpc.publicnode.com", usdc: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", explorer: "https://basescan.org", live: true },
        { id: 42161, name: "Arbitrum One", short: "Arbitrum", rpc: "https://arb1.arbitrum.io/rpc", usdc: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831", explorer: "https://arbiscan.io", live: false },
      ],
    },
    accounts: {
      factory: "CCOQJD54LHPMHO6EFRISVINI7L6S6EZXFZOGTW5YPO3463DOUW2MDLPH",
      operator: "GDLPQDUFYJJZJCWUOZ3BZWUODD2HVMKLJTFYV2O47UOATNBVQEIVA7GL",
      passkeys: null,
    },
    agentPay: null,
    anchor: null,
  },
};

/** The factory that makes one account's deposit addresses. `perAccount`: its calls also take the account. */
export function depotFor(net: NetworkConfig, account: string): { factory: string; perAccount: boolean } {
  const { factory, ownFactory } = net.depot!;
  return ownFactory && account === NETWORKS[net.id].landfall ? { factory: ownFactory, perAccount: false } : { factory, perAccount: true };
}

/** The smallest and largest real-money invoice this site makes, in dollars, until the independent review is done. */
export const REAL_MONEY = { min: 1, max: 100 };

export const DEFAULT_NETWORK: NetworkId = "testnet";

export const DEPLOY_TX_TESTNET =
  "05e5fcaf9ad264294d8b947fb64738a1616bf856bd16c89b48429c85c7386011";

export const DEPLOY_TX_MAINNET =
  "ab1bf9582fb446b981b694b0362a7c5fda4fcaf92bedb218b96598800bee087e";

/** The demo video on YouTube. */
export const VIDEO_ID = "4HFCXebZkVg";

/** The one address the site is served from; used for canonical and preview links. */
export const SITE_URL = "https://landfall-tau.vercel.app";

export const REPO_URL = "https://github.com/angelraph/landfall";
