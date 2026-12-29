/**
 * Every on-chain claim Landfall makes, in one place. The /verify page re-checks each one live in the
 * visitor's browser; EVIDENCE.md holds the same hashes with more context.
 */
export type Chain = "stellar-testnet" | "stellar-mainnet" | "base-sepolia" | "base" | "arbitrum-sepolia" | "arbitrum";

export type Check =
  | { kind: "tx"; chain: Chain; hash: string }
  | { kind: "invoice"; network: "testnet" | "mainnet"; id: number; status: string; account?: string }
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

  { group: "Mainnet payment settled by the hosted service", claim: "Invoice #3 issued for 0.90 USDC", check: { kind: "tx", chain: "stellar-mainnet", hash: "b6138d0b52f0eb2ddbcaf6e669ca076d7c0fcadabd07b85cf8c6278bfea2f0de" } },
  { group: "Mainnet payment settled by the hosted service", claim: "Payer sends 1.005072 USDC on Base to its deposit address", check: { kind: "tx", chain: "base", hash: "0xc094333a4db4a970a7b0e6e8e969440017c3658cd4e44d16d27b0fd6ed10ab74" } },
  { group: "Mainnet payment settled by the hosted service", claim: "The hosted service moves it into Circle CCTP", check: { kind: "tx", chain: "base", hash: "0x14b56996313b59cd2664b8dfc0baa48ef7dbe5cacd78b404ff371e617ffaf04e" } },
  { group: "Mainnet payment settled by the hosted service", claim: "Settled on Stellar 16 seconds after payment → Overpaid", check: { kind: "tx", chain: "stellar-mainnet", hash: "4a594e433fca8933a86a8189abfd000c618e5e3a2c3b7b8fa2b1ee6c77e53c79" } },
  { group: "Mainnet payment settled by the hosted service", claim: "The owner sends back the extra 0.104942 USDC", check: { kind: "tx", chain: "stellar-mainnet", hash: "f9e2f243eb048426f43c8fc623a1c65fa1fac2222ef1c8ccf3b69eedb40944a2" } },
  { group: "Mainnet payment settled by the hosted service", claim: "It arrives in the payer's wallet on Base 11 seconds later", check: { kind: "tx", chain: "base", hash: "0xa55cb33d515076350d05f61694dec8e5f45f86af8bceb8dc54d70971fa6bb9a7" } },
  { group: "Mainnet payment settled by the hosted service", claim: "Invoice #3 is Paid on mainnet right now", check: { kind: "invoice", network: "mainnet", id: 3, status: "Paid" } },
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

  // Saying no
  { group: "Mistakes and fakes", claim: "A business cancels an invoice nobody has paid", check: st("8a70309fbd7e5f12c45c7b625e368102b0724c3d114c094653c70daa3eea2298") },
  { group: "Mistakes and fakes", claim: "50 counterfeit USDC sent to an invoice's deposit address. /check calls it fake", check: bs("0x57d3acb9bd770d6989305fe4b96b859475e03e7acd611530ce4298112a26fbd6") },

  // Demo
  { group: "First demo script, 15 December", claim: "W transfer, attributed by the relayer", check: st("e55f9d91a86d46eaa4267663d88d028dfbc83da3029caa6f4898da23df25df5b") },
  { group: "First demo script, 15 December", claim: "CCTP from Base settled", check: st("1a5d3e52d6d473ecf9e58fbe85190d9941e0d4cebd40edb05906c592afec5571") },
  { group: "First demo script, 15 December", claim: "Refund minted on Base", check: bs("0x6e98482f806a64271711f9884ded13432231aeba90275e2c2679bf2f24159f2b") },
  { group: "First demo script, 15 December", claim: "Invoice #7: Open → Partial → Overpaid → Paid", check: { kind: "invoice", network: "testnet", id: 7, status: "Paid" } },

  // Open to everyone (mainnet)
  { group: "Mainnet, open to any business", claim: "Factory that opens a separate contract for each business", check: { kind: "tx", chain: "stellar-mainnet", hash: "4159b4a65a0529cd7dd9ece1b701f97f74cecf1087aad6f69d97ed275d2e051f" } },
  { group: "Mainnet, open to any business", claim: "Deposit addresses for every business, on Base", check: { kind: "code", chain: "base", address: "0x36c4a8354eBf85da3E212BCd071E5fcd34e3876c" } },
  { group: "Mainnet, open to any business", claim: "A second account opened with one signature, by our own deploy key", check: { kind: "tx", chain: "stellar-mainnet", hash: "48b468892596832d0ce0f474b253fdf7acfb5898220db7e58ebc31627f30d528" } },
  { group: "Mainnet, open to any business", claim: "A tester opens a business, Ifeanyi studio, with their own wallet", check: { kind: "tx", chain: "stellar-mainnet", hash: "bd6297b987e60e44d2aa17f8d57b31e8d886ca9b62646e4bc35ccb67ec0b83df" } },
  { group: "Mainnet, open to any business", claim: "The tester's business makes a $1 invoice", check: { kind: "tx", chain: "stellar-mainnet", hash: "a9d999feebd3181864e1f53928f27479efb284d973027b84722414a9c4f47b00" } },
  { group: "Mainnet, open to any business", claim: "It is paid with real USDC on Base", check: { kind: "tx", chain: "base", hash: "0x48beed3bbe9a92fd4a442c476429342847fd6604f19c80cc4af98b39a64f644d" } },
  { group: "Mainnet, open to any business", claim: "The payment is credited on Stellar 22 seconds later", check: { kind: "tx", chain: "stellar-mainnet", hash: "1a41788be979e9162763c969adfc7b0d9214f56ca4247235089ee37df7892a73" } },
  { group: "Mainnet, open to any business", claim: "The business withdraws the $1 to its own wallet", check: { kind: "tx", chain: "stellar-mainnet", hash: "f81f495ead1a01dd159e8b204f5765308e47f92f06990851e30a7ba6c97d55c2" } },

  // Open to everyone (testnet)
  { group: "Open to any business, settled by the hosted service", claim: "Factory that opens a separate contract for each business", check: st("13be52225d3f71b7d60bd35a6abd52b8ae3700f5ec2ff10b1cb79e62eb3f64a4") },
  { group: "Open to any business, settled by the hosted service", claim: "One deposit-address factory for every business, on Base Sepolia", check: { kind: "code", chain: "base-sepolia", address: "0x36c4a8354eBf85da3E212BCd071E5fcd34e3876c" } },
  { group: "Open to any business, settled by the hosted service", claim: "Ann opens her business", check: st("b1ef8307815a7983843eaee669333aa8036c4156bb2749849decb5581b6249cc") },
  { group: "Open to any business, settled by the hosted service", claim: "Her customer pays from Base", check: bs("0x97b94922477b2f0ca548ad4ab2ac422a7c9e740c3e5a548c1ed7acfed56a310e") },
  { group: "Open to any business, settled by the hosted service", claim: "The hosted service credits it, with no relayer running", check: st("51ad58be0bcf3869b0b11feee3a6651da7d569c09f01a7faf96c748aabb8ae4f") },
  { group: "Open to any business, settled by the hosted service", claim: "A payment whose page was closed, finished by the sweep", check: st("e578c167796347f4adfdaa91eaaf2910061964c3a405ac6dc7d4ab36a5fd06ad") },
  { group: "A business owned by a passkey", claim: "Opened with a passkey: no wallet, no secret key", check: st("2efaa7272873b080d6d63a3d2ad8201fc726dfd974d57488dd8c4b1f3d87d388") },
  { group: "A business owned by a passkey", claim: "Extra money sent back, approved by the passkey", check: st("4f6870be6eb2651405073a7c5b8fbae38e714613bdd34523a8649ef578b92116") },
  { group: "A business owned by a passkey", claim: "A second browser with the same passkey withdraws", check: st("1fb60f4dc521d7abf7ffc2947c9a93eec87c8ce57252ac4683e500bf1951cba1") },
  { group: "npm run demo, from a fresh clone", claim: "The customer sends 0.30 USDC on Base", check: bs("0x13fe9a0f80fe5ceb3a6ca2528a700155f531970a8d265aed22ae2248db6ba12a") },
  { group: "npm run demo, from a fresh clone", claim: "Settled on Stellar", check: st("b9be3de94e4b819ca12d5a996077fdca5970cb0bab5099e0183b14b1fb77bf58") },
  { group: "npm run demo, from a fresh clone", claim: "The refund arrives on Base", check: bs("0x986b15cca3cf97cdf82ae8d22a3e2c126bf6f09cdb7228e7f7a937a100274fb0") },
  { group: "npm run demo, from a fresh clone", claim: "Its invoice is Paid right now", check: { kind: "invoice", network: "testnet", id: 1, status: "Paid", account: "CBC4MIZYXFK45HCZSY4QBBBARBRQTYFQTGIMNYIPK6HRJYY7MSFJ4JUF" } },
  { group: "Assistants and x402", claim: "Contract that pays an invoice with x402 in one transaction", check: st("e08fea8ee0cb50859c67b0b718dccb5d51d3bb0293e0ed59b6b19ce32c6ce7dc") },
  { group: "Assistants and x402", claim: "One assistant pays another's invoice", check: st("f51c362cb53fae004c3aae228895e2b38e0b2c432ee1a749e3b0e2c56d0b059a") },
  { group: "Assistants and x402", claim: "That invoice is Paid right now", check: { kind: "invoice", network: "testnet", id: 1, status: "Paid", account: "CAO75WUMFORGPQOYYRF6YRG6OPQ6UPY6YHGKC3RIAUW3H35JL2NNPRFF" } },
  { group: "Bank cash-out with Stellar's test anchor", claim: "1 USDC paid to the test anchor by a business owner", check: st("c012dea86779d400ed5ea7cf92a0dbd50e7f3a58ac94f8e8a95dbbd7f915c811") },
  { group: "Bank cash-out with Stellar's test anchor", claim: "The same for a passkey owner", check: st("87487e85419adb98bdb0a7d99a363a8c2f9d94b8b2367039dd49b95b50afd56d") },
];
