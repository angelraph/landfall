/**
 * Every on-chain claim Landfall makes, in one place. The /verify page re-checks each one live in the
 * visitor's browser; docs/EVIDENCE.md holds the same hashes with more context.
 */
export type Chain = "stellar-testnet" | "stellar-mainnet" | "base-sepolia" | "base" | "arbitrum-sepolia" | "arbitrum";

export type Check =
  | { kind: "tx"; chain: Chain; hash: string }
  | { kind: "invoice"; network: "testnet" | "mainnet"; id: number; status: string }
  | { kind: "code"; chain: Chain; address: string };

export type Claim = { group: string; claim: string; check: Check };

export const CHAINS: Record<Chain, { label: string; explorerTx: string; explorerAddr: string; rpc?: string; horizon?: string }> = {
  "stellar-testnet": {
    label: "Stellar testnet",
    explorerTx: "https://stellar.expert/explorer/testnet/tx/",
    explorerAddr: "https://stellar.expert/explorer/testnet/contract/",
    horizon: "https://horizon-testnet.stellar.org",
  },
  "stellar-mainnet": {
    label: "Stellar mainnet",
    explorerTx: "https://stellar.expert/explorer/public/tx/",
    explorerAddr: "https://stellar.expert/explorer/public/contract/",
    horizon: "https://horizon.stellar.org",
  },
  "base-sepolia": { label: "Base Sepolia", explorerTx: "https://sepolia.basescan.org/tx/", explorerAddr: "https://sepolia.basescan.org/address/", rpc: "https://sepolia.base.org" },
  base: { label: "Base", explorerTx: "https://basescan.org/tx/", explorerAddr: "https://basescan.org/address/", rpc: "https://base-rpc.publicnode.com" },
  "arbitrum-sepolia": {
    label: "Arbitrum Sepolia",
    explorerTx: "https://sepolia.arbiscan.io/tx/",
    explorerAddr: "https://sepolia.arbiscan.io/address/",
    rpc: "https://sepolia-rollup.arbitrum.io/rpc",
  },
  arbitrum: { label: "Arbitrum One", explorerTx: "https://arbiscan.io/tx/", explorerAddr: "https://arbiscan.io/address/", rpc: "https://arb1.arbitrum.io/rpc" },
};

const st = (hash: string): Check => ({ kind: "tx", chain: "stellar-testnet", hash });
const bs = (hash: string): Check => ({ kind: "tx", chain: "base-sepolia", hash });

export const CLAIMS: Claim[] = [
  { group: "Mainnet payment, Base to Stellar and back", claim: "Payer sends 1.10 USDC on Base to invoice #1's deposit address", check: { kind: "tx", chain: "base", hash: "0xd5e062ffeedbab17aa236e5532cd28db05cc3793f7686d84c538ea332043e9ab" } },
  { group: "Mainnet payment, Base to Stellar and back", claim: "Relayer moves it into Circle CCTP", check: { kind: "tx", chain: "base", hash: "0x72655ce31d39104716a8ce911f69ee65a9009efe0bee43cbacb4674ee3f20101" } },
  { group: "Mainnet payment, Base to Stellar and back", claim: "Settled on Stellar 25 seconds after payment → Overpaid", check: { kind: "tx", chain: "stellar-mainnet", hash: "46c478a591307ab2c427104c8be450dfbc27c40347781f0f3d5ffd4ee061019d" } },
  { group: "Mainnet payment, Base to Stellar and back", claim: "The 0.099857 USDC overpayment is burned back to Base", check: { kind: "tx", chain: "stellar-mainnet", hash: "4cf9a05e493ee8e9173c4dd376cddea7cbf7fc55709161592e4377058eda8ebd" } },
  { group: "Mainnet payment, Base to Stellar and back", claim: "Refund arrives in the payer's wallet on Base", check: { kind: "tx", chain: "base", hash: "0x099b1bb78462b2395055703b936f522f809653163fba7e65dd089c229742cbef" } },
  { group: "Mainnet payment, Base to Stellar and back", claim: "Invoice #1 is Paid on mainnet right now", check: { kind: "invoice", network: "mainnet", id: 1, status: "Paid" } },
  { group: "Mainnet payment, Base to Stellar and back", claim: "Owner withdraws the 1.00 USDC to their own wallet", check: { kind: "tx", chain: "stellar-mainnet", hash: "6afeeb145bd58867e2ca6894dd9b4d49ba621395c5ac231a3583b657a6c74f5e" } },

  { group: "Mainnet payment to a W address, no memo", claim: "Invoice #2 issued for 1 USDC", check: { kind: "tx", chain: "stellar-mainnet", hash: "cd9721894a28cfc8b4802c5b5d321f5a903a42a206d1fb9850a0434f312964ab" } },
  { group: "Mainnet payment to a W address, no memo", claim: "Plain 1 USDC transfer to invoice #2's W address", check: { kind: "tx", chain: "stellar-mainnet", hash: "9bc6d311dd5f5362dd2313a9c7de74ebb121a86bb48ee8b23539643a0baaf932" } },
  { group: "Mainnet payment to a W address, no memo", claim: "Relayer credits it by itself 10 seconds later", check: { kind: "tx", chain: "stellar-mainnet", hash: "069ac5fe790e894f880fe6ecdd6bbc25986d5ff0059db723d4cd404357b084b1" } },
  { group: "Mainnet payment to a W address, no memo", claim: "Invoice #2 is Paid on mainnet right now", check: { kind: "invoice", network: "mainnet", id: 2, status: "Paid" } },

  // Mainnet
  { group: "Stellar mainnet", claim: "Landfall contract created on Stellar mainnet", check: { kind: "tx", chain: "stellar-mainnet", hash: "ab1bf9582fb446b981b694b0362a7c5fda4fcaf92bedb218b96598800bee087e" } },
  { group: "Stellar mainnet", claim: "Owner authorises the relayer as operator", check: { kind: "tx", chain: "stellar-mainnet", hash: "a76f52691e66d6798aaf864d2457a3459f1649bc481c882700e4e68ed99ea3f1" } },
  { group: "Stellar mainnet", claim: "Invoice #1 issued for 1 USDC", check: { kind: "tx", chain: "stellar-mainnet", hash: "0f2cae4a805e47b104c92d223756a9c83ccccf66d103513ad87ed092a0dbcf4e" } },
  { group: "Stellar mainnet", claim: "Deposit-address factory live on Base mainnet, at the same address as on testnet", check: { kind: "code", chain: "base", address: "0xcFAC1b7A0ecc27041D9CFBa572182Bf3D62CBd59" } },

  // Second EVM chain
  { group: "Paid from Arbitrum, refunded to Arbitrum", claim: "Payer sends 1.10 USDC on Arbitrum Sepolia to invoice #8's deposit address", check: { kind: "tx", chain: "arbitrum-sepolia", hash: "0x5f23888891febb388dcc5bbe5f8b66a07d2f69ffb15085fe8d5bc9c7b73e9306" } },
  { group: "Paid from Arbitrum, refunded to Arbitrum", claim: "Relayer moves it into Circle CCTP", check: { kind: "tx", chain: "arbitrum-sepolia", hash: "0x5004921e37c60941b832da3089a129b4175840d4bbde109a8a86e8934c5c8718" } },
  { group: "Paid from Arbitrum, refunded to Arbitrum", claim: "Settled on Stellar → Overpaid", check: { kind: "tx", chain: "stellar-testnet", hash: "f1dec3992174a7da7ac77857e1012811b9de40b409aa5dc6456f786b2ed76bd6" } },
  { group: "Paid from Arbitrum, refunded to Arbitrum", claim: "The overpayment is burned back to Arbitrum", check: { kind: "tx", chain: "stellar-testnet", hash: "2c16fbab4b7cb921705e01200fe2e93ed467f9c0bf09328779292daeff9039a4" } },
  { group: "Paid from Arbitrum, refunded to Arbitrum", claim: "Refund arrives on Arbitrum Sepolia", check: { kind: "tx", chain: "arbitrum-sepolia", hash: "0x131d0b42b4acb6db46f7f2b36cd6556bb0289ad2cd128269a9fad9161be3fdcd" } },
  { group: "Paid from Arbitrum, refunded to Arbitrum", claim: "Invoice #8 is Paid, surplus refunded", check: { kind: "invoice", network: "testnet", id: 8, status: "Paid" } },

  // Contract
  { group: "Landfall contract", claim: "Deployed on Stellar testnet, wired to Circle CCTP", check: st("05e5fcaf9ad264294d8b947fb64738a1616bf856bd16c89b48429c85c7386011") },
  { group: "Landfall contract", claim: "Invoice #3 paid in full with pay()", check: st("96dfed9702de796430ecd259cdd97bc0f3eb61233dd1df1ef1880aa835aa4e6d") },
  { group: "Landfall contract", claim: "Invoice #3 is Paid on-chain right now", check: { kind: "invoice", network: "testnet", id: 3, status: "Paid" } },

  // W addresses
  { group: "W address per invoice (CAP-84)", claim: "Plain USDC transfer to invoice #1's W address, no memo", check: st("8aef0fdde7279ec30f5612cad3f20b4bf034a5634374a086dc137b75981cd6a3") },
  { group: "W address per invoice (CAP-84)", claim: "attribute() credits it once; a replay is rejected", check: st("55e9adc4ded8f332c768dc59b4395eee21b396fd9d5c4b828772de8d17f6569b") },
  { group: "W address per invoice (CAP-84)", claim: "Relayer attributes a 70 USDC W transfer by itself", check: st("c81200d2f4dbfcb28e643afbe0b989e944d6699f8dc860443e1023d26779dad7") },
  { group: "W address per invoice (CAP-84)", claim: "Invoice #2 is Paid (50 direct + 70 by W address)", check: { kind: "invoice", network: "testnet", id: 2, status: "Paid" } },

  // CCTP
  { group: "Cross-chain with Circle CCTP", claim: "Base Sepolia: 12 USDC burned to invoice #4 with a refund route", check: bs("0x4aaf1e499606dc62dbeed0d765561d782e708205d3e316a3ccae0bc9c178cccf") },
  { group: "Cross-chain with Circle CCTP", claim: "settle_cctp: minted and credited in one call → Overpaid", check: st("cba6c084963eb8065250f0779640e0bc3ae7dd83847dea90c5d9bc24ed3dc022") },
  { group: "Cross-chain with Circle CCTP", claim: "refund_cctp: the contract burns the surplus back to Base", check: st("045dc72b09b346aab5da774897c7e1b7bd7c01f3a6448e5378e9381065e78d99") },
  { group: "Cross-chain with Circle CCTP", claim: "Base Sepolia: refund minted to the payer", check: bs("0xc8afacac0319e131b81f6145a4458cad2e1ca369aeabc78223e45826c4d38cf6") },
  { group: "Cross-chain with Circle CCTP", claim: "Invoice #4 is Paid, surplus refunded", check: { kind: "invoice", network: "testnet", id: 4, status: "Paid" } },
  { group: "Cross-chain with Circle CCTP", claim: "Relayer settles a 5 USDC Base burn by itself", check: st("b693e9720328a5a39677453fea83cef0483a74163b589f6089fffe5eb3f884bd") },

  // Deposit addresses
  { group: "Deposit address on any EVM chain", claim: "Same-address factory live on Base Sepolia", check: { kind: "code", chain: "base-sepolia", address: "0xcFAC1b7A0ecc27041D9CFBa572182Bf3D62CBd59" } },
  { group: "Deposit address on any EVM chain", claim: "The same factory address is live on Arbitrum Sepolia", check: { kind: "code", chain: "arbitrum-sepolia", address: "0xcFAC1b7A0ecc27041D9CFBa572182Bf3D62CBd59" } },
  { group: "Deposit address on any EVM chain", claim: "Payer sends plain USDC to invoice #6's deposit address", check: bs("0xcaac43bc82152c7bbd469b75bc751995ab6feb67a545b995fd59d43d8b9362b0") },
  { group: "Deposit address on any EVM chain", claim: "Relayer flushes it through CCTP two seconds later", check: bs("0x552fa91992664bef6912a33e65ac661da07ffc44315a789a56f69bb83fb9154a") },
  { group: "Deposit address on any EVM chain", claim: "Relayer settles it on Stellar → Overpaid", check: st("f0a966db7738de79ff0684e3205309ab9f4b28e2002d63132a2f0e6bb9738da4") },
  { group: "Deposit address on any EVM chain", claim: "Surplus refunded and minted back on Base", check: bs("0xb2be180786da6b999782252b1dc1b90726c2152f3f43fff416c5b132115b9147") },
  { group: "Deposit address on any EVM chain", claim: "Invoice #6 is Paid", check: { kind: "invoice", network: "testnet", id: 6, status: "Paid" } },

  // Demo
  { group: "One-command demo (npm run demo)", claim: "W transfer, attributed by the relayer", check: st("e55f9d91a86d46eaa4267663d88d028dfbc83da3029caa6f4898da23df25df5b") },
  { group: "One-command demo (npm run demo)", claim: "CCTP from Base settled", check: st("1a5d3e52d6d473ecf9e58fbe85190d9941e0d4cebd40edb05906c592afec5571") },
  { group: "One-command demo (npm run demo)", claim: "Refund minted on Base", check: bs("0x6e98482f806a64271711f9884ded13432231aeba90275e2c2679bf2f24159f2b") },
  { group: "One-command demo (npm run demo)", claim: "Invoice #7: Open → Partial → Overpaid → Paid", check: { kind: "invoice", network: "testnet", id: 7, status: "Paid" } },
];
