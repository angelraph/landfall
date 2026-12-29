# On-chain evidence

Every line can be checked on an explorer. Nothing is simulated.

## Stellar mainnet and Base mainnet

Unaudited: small amounts only.

- Landfall: `CDQDZ4RISU3XMMEXQGJPZKHQI2WPDEA7IYJQLWDBX2KNF54OWR5K3BBL` (stellar.expert/explorer/public), owner `GAJLCQNDXJKUHV3ND6BDARIXC4RLGN62ZPHLW6JVIQZGZIY3DOFNZHCT`
- Wasm sha256 `5565240c75336e90b51781e06e0abe2bb04106be72a8fbdfa21af873ab694b09`: the output of `stellar contract build` (CLI 30.0.1, Rust 1.96.0) on this repository, on Windows. [GitHub rebuilds it on every push](https://github.com/angelraph/landfall/actions/workflows/ci.yml) and fails unless it is byte for byte the contract on mainnet. On Linux the compiler puts the same functions in another order, so the hash there is `cccee366...`
- Deposit-address factory: `0xcFAC1b7A0ecc27041D9CFBa572182Bf3D62CBd59`, the same address on mainnet and testnet chains

| When (UTC) | Chain | What | Tx |
|---|---|---|---|
| 24 Dec | Stellar | Upload the Landfall wasm | `f5a7b1de1728d00103bf1630dc4bf867da7211fe3505b13d15f27b589008a422` |
| 24 Dec | Stellar | Create Landfall, wired to Circle's mainnet USDC and CCTP v2 contracts | `ab1bf9582fb446b981b694b0362a7c5fda4fcaf92bedb218b96598800bee087e` |
| 24 Dec 08:54 | Stellar | Owner signs `set_operator` (relayer may attribute and refund, not withdraw) | `a76f52691e66d6798aaf864d2457a3459f1649bc481c882700e4e68ed99ea3f1` |
| 24 Dec 08:54 | Stellar | Owner issues invoice #1: 1 USDC | `0f2cae4a805e47b104c92d223756a9c83ccccf66d103513ad87ed092a0dbcf4e` |
| 24 Dec | Base | Deploy LandfallDepotFactory | `0x3c9e2fce3f20a5a6492f41c487f3806c1657a278daaafd38a89e57528a26ccf7` |

### Real USDC, Base → Stellar → Base (invoice #1)

The payer sent 1.10 USDC on Base to invoice #1's deposit address `0x903B8FeE41e124659567692bCD147050bDe0d30C` as an ordinary transfer. The relayer did the next two steps on its own; the refund was started by the operator. From payment to settlement took **25 seconds**.

| 24 Dec (UTC) | Chain | What | Tx |
|---|---|---|---|
| 09:14:43 | Base | Payer `0x9Ffe8BF12437D30dC0BB321EE9Ad76b488F664FB` sends 1.10 USDC to the deposit address | `0xd5e062ffeedbab17aa236e5532cd28db05cc3793f7686d84c538ea332043e9ab` |
| 09:14:53 | Base | Relayer flushes it into Circle CCTP | `0x72655ce31d39104716a8ce911f69ee65a9009efe0bee43cbacb4674ee3f20101` |
| 09:15:08 | Stellar | Relayer calls `settle_cctp`: 1.099857 received (Circle's fast fee was 0.000143), 1.00 applied, 0.099857 surplus → **Overpaid** | `46c478a591307ab2c427104c8be450dfbc27c40347781f0f3d5ffd4ee061019d` |
| 09:15:38 | Stellar | Operator calls `refund_cctp`: 0.099857 burned to Base; invoice → **Paid** | `4cf9a05e493ee8e9173c4dd376cddea7cbf7fc55709161592e4377058eda8ebd` |
| 09:16:07 | Base | `receiveMessage` mints the refund: payer balance 0.905204 → 1.005061 USDC | `0x099b1bb78462b2395055703b936f522f809653163fba7e65dd089c229742cbef` |
| 09:20:48 | Stellar | Owner signs `withdraw` on Desk: 1.00 USDC to the owner's wallet, contract back to 0 | `6afeeb145bd58867e2ca6894dd9b4d49ba621395c5ac231a3583b657a6c74f5e` |

### Real USDC to a W address, no memo (invoice #2)

An ordinary USDC transfer from Freighter to invoice #2's W address `WDQDZ4RISU3XMMEXQGJPZKHQI2WPDEA7IYJQLWDBX2KNF54OWR5K2AAAAAAAAAAAAIKXE`. The relayer read the invoice number from the transfer event and credited it by itself, 10 seconds later.

| 24 Dec (UTC) | Chain | What | Tx |
|---|---|---|---|
| 09:31:48 | Stellar | Owner issues invoice #2: 1 USDC | `cd9721894a28cfc8b4802c5b5d321f5a903a42a206d1fb9850a0434f312964ab` |
| 09:32:53 | Stellar | 1.00 USDC sent to the W address | `9bc6d311dd5f5362dd2313a9c7de74ebb121a86bb48ee8b23539643a0baaf932` |
| 09:33:03 | Stellar | Relayer calls `attribute`; invoice → **Paid** | `069ac5fe790e894f880fe6ecdd6bbc25986d5ff0059db723d4cd404357b084b1` |

### Rehearsal of the exact mainnet build on testnet

The main testnet contract below was built just before a lint auto-fix, so its bytes differ from the published source (wasm `789fcaba…`; identical interface). The mainnet wasm was therefore deployed to testnet as `CALY5ZZCN4QLFLQDSNRZRSD4K54AYAL2PFNU4KGQZFBLLODB4FIRDEEY` and put through the full demo first.

| Chain | What | Tx |
|---|---|---|
| Stellar testnet | Create the rehearsal contract | `27990e4dbc4e329251bc87b5b0f3efcf9758884c53b00a75c68904a14d3e1e8a` |
| Stellar testnet | Invoice #1 created: 1.50 USDC | `0c225ca57f054262b28674b6f7048cea8516baf55436100cfc55a446971af3f3` |
| Stellar testnet | 0.50 USDC to its W address | `fdf78e8117ec43fa93e516e693c9f186684bd4590bf2d2d7e9c432a346a15fc7` |
| Stellar testnet | Relayer attributes it → **Partial** | `2faa270597bc200c03a518283b8e26882e7ac4e033c00961ea3ce6a78bde66f5` |
| Base Sepolia | 1.20 USDC burned with a refund route | `0x0a20b47f325ba3078641110c3ee10bfd7cb75e91232b3c1d9ebab710419e3ba2` |
| Stellar testnet | `settle_cctp` → **Overpaid**, 0.19984 surplus | `698f18adbc008020abf65a04bcce6d46b647ba629d56302f1be22d9a22245b75` |
| Stellar testnet | `refund_cctp` | `43de324196253d67120e659150c2e621a36d0f500da6e3107559ee4a658f26f8` |
| Base Sepolia | Refund minted: 40.297894 → 40.497738 USDC; invoice **Paid** | `0x865784742b6567c02ade66cdbcf035aed9b995b2a4e6e4898ff78145e666f635` |

### One factory address on every chain (testnet)

`LandfallDepotFactory` takes no constructor arguments and is deployed through the deterministic CREATE2 deployer, so each invoice has the same deposit address on every chain.

| Chain | Version | Factory | Tx |
|---|---|---|---|
| Base Sepolia | v3 (current) | `0xcFAC1b7A…2CBd59` | `0xc511873ef35f58a65b9bb329eb4890a4436e4b6c1d1c637ef10e0169f99e1556` |
| Arbitrum Sepolia | v3 (current) | `0xcFAC1b7A…2CBd59` | `0x40a8e6b20a6df8a08caefb7c7dc3a556e73828d78a175b0ae44db9a1d1d1a831` |
| Base Sepolia | v2 (superseded: no mainnet id) | `0x5E73C5A4…241c57` | `0xce40179a40c8b4da921ac6c9605ac0d791c3b9e8dae26176cfbfa86c688b0c89` |
| Arbitrum Sepolia | v2 (superseded) | `0x5E73C5A4…241c57` | `0x8439757c667527a4c5531c99766026261174226c32b8dfe38ecbcecd44494464` |

### Paid from Arbitrum Sepolia, refunded to Arbitrum Sepolia (testnet invoice #8)

The same factory address on a second chain. The payer sent a plain 1.10 USDC transfer to `0x98DA7cF1d61bd30042596117Ef5f6755D768bAf4` (`npm run pay:depot`), one relayer pass flushed and settled it, and the operator started the refund.

| 24 Dec (UTC) | Chain | What | Tx |
|---|---|---|---|
| 09:23:54 | Stellar testnet | Invoice #8 created: 1 USDC | `aab0747c5be36fecb32b365b0f36c413e333513d36b221b7d6f6873abdab5d85` |
| 09:24:11 | Arbitrum Sepolia | 1.10 USDC sent to the deposit address | `0x5f23888891febb388dcc5bbe5f8b66a07d2f69ffb15085fe8d5bc9c7b73e9306` |
| 09:24:38 | Arbitrum Sepolia | Relayer flushes it into Circle CCTP | `0x5004921e37c60941b832da3089a129b4175840d4bbde109a8a86e8934c5c8718` |
| 09:24:54 | Stellar testnet | Relayer settles it → **Overpaid**, 0.099857 surplus | `f1dec3992174a7da7ac77857e1012811b9de40b409aa5dc6456f786b2ed76bd6` |
| 09:25:14 | Stellar testnet | `refund_cctp` to CCTP domain 3 (Arbitrum); invoice → **Paid** | `2c16fbab4b7cb921705e01200fe2e93ed467f9c0bf09328779292daeff9039a4` |
| 09:25:28 | Arbitrum Sepolia | Refund minted: 38.9 → 38.999857 USDC | `0x131d0b42b4acb6db46f7f2b36cd6556bb0289ad2cd128269a9fad9161be3fdcd` |

## Stellar testnet: first payments

Contract: `CCUW74VFMZNN52XYMT6GFK24S5FATTFRKSRM2M4FUK5YWZUJRTPYM4SO`

| When (UTC) | What | Tx |
|---|---|---|
| 14 Dec 19:46 | Deploy Landfall (constructor wired to Circle CCTP testnet) | `05e5fcaf9ad264294d8b947fb64738a1616bf856bd16c89b48429c85c7386011` |
| 14 Dec 20:06 | Invoice #1 created: 250 USDC | `7290ba15356e0e46b539cb93662f1f3bbf9cad4cd3ed100f0e51101a9081d1a9` |
| 14 Dec 20:06 | Invoice #2 created: 120 USDC | `24d4d0d04301072d0f3c5b50b250466d4b81343637548b098007a3014f27afe4` |
| 14 Dec 20:06 | Invoice #3 created: 48 USDC | `97db3f5355346aac91a4b57ad190c4593b57ee920404961a1b86f88f495da171` |
| 14 Dec 20:08 | Invoice #3 paid in full with `pay` → **Paid** | `96dfed9702de796430ecd259cdd97bc0f3eb61233dd1df1ef1880aa835aa4e6d` |
| 14 Dec 20:08 | Invoice #2 paid 50 of 120 → **Partial** | `c93634c50d09214212bda556615674d9986f5870a472cc96523a663014006f37` |
| 14 Dec 20:08 | **Plain USDC SAC transfer to invoice #1's W address** `WCUW74VF…AAHGQS`; the event carries `to_muxed_id: 1` (CAP-84 on live testnet) | `8aef0fdde7279ec30f5612cad3f20b4bf034a5634374a086dc137b75981cd6a3` |
| 14 Dec 20:08 | `attribute` credits that transfer to invoice #1 → **Paid**; replaying the same reference fails with `Error(Contract, #4)` AlreadyAttributed | `55e9adc4ded8f332c768dc59b4395eee21b396fd9d5c4b828772de8d17f6569b` |

The test payer's USDC came from the testnet DEX (XLM → USDC path payment `a5408694…0683`), so no faucet was needed.

## Cross-chain round trip: Base Sepolia → Stellar → Base Sepolia (CCTP v2)

Invoice #4 is for 10 USDC. The payer sends **12 USDC from Base Sepolia** with a refund route, the overpayment is refunded **back to Base Sepolia**, and the invoice ends **Paid**.

| When (UTC) | Chain | What | Tx |
|---|---|---|---|
| 14 Dec 21:04 | Stellar | Invoice #4 created: 10 USDC | `f8d986ef7d97a44a97db181f00d6ba57b874460bf6028204bd4aa0be8d82836e` |
| 14 Dec 21:27 | Base Sepolia | `depositForBurnWithHook` 12 USDC, fast (1000), destination domain 27; Landfall is both mintRecipient and destinationCaller; hook = `LANDFALL·v1·#4·refund→domain 6, 0xD771…7E00` | `0x4aaf1e499606dc62dbeed0d765561d782e708205d3e316a3ccae0bc9c178cccf` |
| 14 Dec 21:28 | Stellar | `settle_cctp(message, attestation)` → `Some(4)`: 11.99844 credited (12 − Circle fast fee 0.00156), 10 applied, 1.99844 surplus, status **Overpaid**, refund route stored | `cba6c084963eb8065250f0779640e0bc3ae7dd83847dea90c5d9bc24ed3dc022` |
| 14 Dec 21:28 | Stellar | `refund_cctp` burns the 1.99844 surplus through Circle's TokenMessengerMinter to domain 6, mint recipient `0xD771…7E00`; invoice → **Paid**, refunded 1.99844 | `045dc72b09b346aab5da774897c7e1b7bd7c01f3a6448e5378e9381065e78d99` |
| 14 Dec 21:4x | Base Sepolia | `receiveMessage` mints the refund: payer balance 8 → 9.99844 USDC | `0xc8afacac0319e131b81f6145a4458cad2e1ca369aeabc78223e45826c4d38cf6` |

Final invoice #4: received 11.99844 = applied 10 + surplus 0 + refunded 1.99844.
Scripts: `services/relayer` (`pay:cctp`, `settle`, `receive:evm`). Note: Circle IRIS looks up Stellar burns by the bare hex tx hash, without `0x`.

## Automatic relayer (no manual steps)

`services/relayer` (`npm run relayer`) ran as a loop. Two fresh payments were sent; the relayer handled both on its own.

| When (UTC) | Chain | What | Tx |
|---|---|---|---|
| 14 Dec 21:50 | Stellar | Invoice #5 created: 5 USDC | `55da76a4718daa758140f7eb09cab7948522a65244be27c7c9c62d4922d5dc6c` |
| 14 Dec 21:50 | Stellar | Plain USDC transfer of 70 to invoice #2's W address | `2263dfdb61927dba09d785a7de0f9cafee3265ea4679a09700a090748ba28b8b` |
| 14 Dec 21:50 | Stellar | **Relayer** `attribute` (reference = sha256(event id)) → invoice #2 **Paid** (50 + 70), 11 s after the transfer was seen | `c81200d2f4dbfcb28e643afbe0b989e944d6699f8dc860443e1023d26779dad7` |
| 14 Dec 21:50 | Base Sepolia | 5 USDC `depositForBurnWithHook` to invoice #5 (fast) | `0x42c6fa34dbf7ac7b4a979af85e78755e9da87df242edd6a04e2d1fe8c22204c4` |
| 14 Dec 21:51 | Stellar | **Relayer** waits for the IRIS attestation, then `settle_cctp` → invoice #5 credited 4.99935, 14 s after the burn was seen | `b693e9720328a5a39677453fea83cef0483a74163b589f6089fffe5eb3f884bd` |
| 14 Dec 21:5x | Stellar | Direct `pay` of the 0.00065 fee shortfall → invoice #5 **Paid** | `6c18787a6d135e36348cb941a9279ef444422d91778edf0187dbf64ea36eafbd` |

Idempotency check: on a pass over the earlier burn (0x4aaf…) and W transfer (8aef…), the relayer recognised both as done (Circle `is_nonce_used`, and `is_attributed` by event reference or legacy tx-hash reference) and submitted nothing.

Finding: a fast CCTP transfer deducts Circle's fee (1.3 bps on Base Sepolia → Stellar) from the minted amount, so sending exactly the invoice amount leaves it Partial. `pay:cctp` now grosses up the burn (amount = ceil(net × 10 000 / (10 000 − bps))) so the invoice receives the full amount.

## Per-invoice deposit address on Base (payer only sends USDC)

`contracts/evm-depot`: immutable `DepotFactory` with no owner. The deposit address is CREATE2 of (invoice id, refund address). Anyone can call `flush`; the fee is capped at 2 bps.

| When (UTC) | Chain | What | Tx |
|---|---|---|---|
| 15 Dec 01:2x | Base Sepolia | `DepotFactory` deployed at `0xf92DDF5eD841De3aBf585Eae3fFA692C0b67528F` | `0xbb4ed82591078d569054855bda8d380f20d46442ae0a2df83008fec7bb2f9117` |
| 15 Dec 01:3x | Stellar | Invoice #6 created: 2.50 USDC | (owner account history) |
| 15 Dec 01:35 | Base Sepolia | Payer's **plain ERC-20 transfer** of 3 USDC to `0x0633506682DC42D94C0F65433705890376142bF7` (invoice #6, refund to payer) | `0xcaac43bc82152c7bbd469b75bc751995ab6feb67a545b995fd59d43d8b9362b0` |
| 15 Dec 01:35:30 | Base Sepolia | **Relayer** `flush` → `depositForBurnWithHook` from the depot (fast) | `0x552fa91992664bef6912a33e65ac661da07ffc44315a789a56f69bb83fb9154a` |
| 15 Dec 01:35:51 | Stellar | **Relayer** `settle_cctp` → invoice #6 **Overpaid**: received 2.99961, applied 2.50, surplus 0.49961 | `f0a966db7738de79ff0684e3205309ab9f4b28e2002d63132a2f0e6bb9738da4` |
| 15 Dec | Stellar | `refund_cctp` burns the 0.49961 surplus to the payer's Base address (route carried by the depot hook) | `8c7f1b2889cafb7d61576fef4c130ce6d49962b91fdbb36f73f8b481a0a7af58` |
| 15 Dec | Base Sepolia | `receiveMessage`: payer 1.99844 → 2.49805 USDC; invoice #6 **Paid** | `0xb2be180786da6b999782252b1dc1b90726c2152f3f43fff416c5b132115b9147` |

Test suite: 12 unit and fuzz tests, plus a fork test that burns through Circle's real TokenMessengerV2 on a Base Sepolia fork. The hook bytes are pinned to the hook the TypeScript client produced for invoice #4.

## One-command demo (`npm run demo` in services/relayer)

Run on 15 Dec against Stellar testnet and Base Sepolia; exit code 0. Invoice #7 (1.50 USDC): Open → Partial (W address, attributed by a relayer pass) → Overpaid (CCTP from Base with a refund route) → Paid (surplus 0.19984 refunded and minted on Base, payer 1.29805 → 1.497894).

| Step | Tx |
|---|---|
| create_invoice #7 | `c5211676a2cb871209b2ab2e562a66938e39be37309b0463b3599e2471da347d` |
| W transfer 0.50 (no memo) | `36224bda64e2f0a2f0d0d811b35e4f480852a00a3c968454cfe11c78f3cfdb21` |
| attribute (relayer) | `e55f9d91a86d46eaa4267663d88d028dfbc83da3029caa6f4898da23df25df5b` |
| Base Sepolia burn 1.20 | `0x244e160195f758938657e196593e1a2d43c0d5944c63ae709e5f7c3e847d55e5` |
| settle_cctp | `1a5d3e52d6d473ecf9e58fbe85190d9941e0d4cebd40edb05906c592afec5571` |
| refund_cctp | `d22cbf1041ef69805954e0aaba52758c02da9bd1c08e26ff538cabcc56a11a5f` |
| Base Sepolia receiveMessage | `0x6e98482f806a64271711f9884ded13432231aeba90275e2c2679bf2f24159f2b` |

## The /integrate steps, followed as written (testnet)

The published commands were run on 24 December to check they work. The local build has the same wasm hash as mainnet (`5565240c...`).

| What | Tx |
|---|---|
| Deploy a fresh contract `CARVOHKU6H7UAI3GBHODK6ZNEZTNCTF43YVFJXN2Y3UOHX6T5AYQV4YD` | `0e92eb5777abe1b0acda31974ead6139e39752e8a2b5296697f301ec774651a6` |
| `create_invoice`: 25 USDC, returned id 1 | `746adcce6c1b0a791c2b559f73c5c2777fb7afa766d47852c01b4b065dd39983` |

## Any business can open an account (24 December, testnet)

`contracts/landfall-factory` opens a separate Landfall contract for each owner, from the same wasm as mainnet (`5565240c...`). `DepotFactoryV4` gives every business its own deposit addresses from one factory per chain.

| Chain | What | Tx |
|---|---|---|
| Stellar | `landfall-factory` deployed at `CAIPV4PN5N5IRYGMV3EP5ADDFBYCLBQ2QB3I3ABXLIXDFPOMRSH4YHWY` | `13be52225d3f71b7d60bd35a6abd52b8ae3700f5ec2ff10b1cb79e62eb3f64a4` |
| Base Sepolia | `DepotFactoryV4` deployed at `0x36c4a8354eBf85da3E212BCd071E5fcd34e3876c` | `0xad60dd0800a34dd7617ffd67197ffb6da650d49d8897bf60cb1bef1ac7531333` |
| Arbitrum Sepolia | The same factory, at the same address | `0x96dee82adf577e3b0b4ecf2b761f609003e6932849cb545257a138a63b393400` |
| Base Sepolia | 30 test USDC to the hosted test wallet `0x7e823f16E619efFBEb888BFC3d1763A8ed1C4830` | `0x2912743fa4ab510e4a63228526928a7f145d5a4d13ac544320451a35ad240d70` |
| Stellar | `set_operator`: the project's testnet contract now uses the hosted service | `7429c022810bcaddd13ae8c6bbcb10cd53c9ecd4c44eb46fe26291680b1e384a` |

## Settlement without anyone's computer: two businesses, hosted service only (24 December, testnet)

Ann's contract is `CDNIJDP7VTRFBV662ZO6M5NS55XQMYMM573YTIBOJRHQMBHUGGG3SHGL`, Bob's is `CAIHFLMOP2UIOS7LENTWA6XJI5NYQ6575B3O7OQGPZFPMGHQ7IJHPKKZ`. Each customer payment is a plain USDC transfer on Base Sepolia to the invoice's own address. Everything after it was done by the site's API routes; the relayer was not running on testnet.

| What | Tx |
|---|---|
| Ann opens her account (one signature) | `b1ef8307815a7983843eaee669333aa8036c4156bb2749849decb5581b6249cc` |
| Bob opens his account | `1e1671a482406ad811751d21a4316cc41b09cbc211e34fc4c35fb06f5c4d5e04` |
| Ann #1 (0.10): customer sends 0.15 | `0x97b94922477b2f0ca548ad4ab2ac422a7c9e740c3e5a548c1ed7acfed56a310e` |
| Ann #1 credited, once, with two tabs asking at the same time | `51ad58be0bcf3869b0b11feee3a6651da7d569c09f01a7faf96c748aabb8ae4f` |
| Ann sends back the extra 0.049981 | `1854e8ae603f3b71c4876a4f5facf5eaf4ae48a3d6ab01c882abf23dba56aa5b` |
| It arrives on Base Sepolia | `0x66caf8323df931398aed81a5e814aaaa39f843334b495172bc843ed31260b96f` |
| Ann withdraws 0.01 | `46f9b93258a9c034c2fc86292daf1c194ff8bb4897d136a8fdf5bd8f3bb724ef` |
| Bob #1 (0.20): customer sends 0.25 | `0x7a35575d10082fbb79543c734847979e5089624a00e66318fbdb29bc552ba514` |
| Bob #1 credited | `874090930425c57684180cd22eea31090d410d13da81bd10ce67b478a3322d19` |
| Ann #2 and Bob #2 paid at the same moment: customer sends 0.20 | `0x87afbaa60c9eb64bab9fa0cd66c73eb0bc19321608cc4e9b4ae738c1115b0b5f` |
| ... and 0.17 | `0x1aa3e41cc7033fb1d2bfead167a5b4df3860f4ddc9b533575e37561b9fec7174` |
| Ann #2 credited 22 s after the payment | `ac41eafea9d410e5af7d28feb89224c3d19ae881e6fac3fe0ce83aae4b00e696` |
| Bob #2 credited 25 s after the payment | `46fbda9e627be805ece9ca062fc6b263a080b857af8633b7e6dc1d5964cc58d5` |
| Bob #3, on the live site: customer sends 0.15, then the page is closed | `0xed7a4005dd19be6c7d3f896991f31dd2308d8ebe85c559bccbacc3390d46a12b` |
| Bob #3 finished by the sweep (`/api/sweep`), started by hand from GitHub | `e578c167796347f4adfdaa91eaaf2910061964c3a405ac6dc7d4ab36a5fd06ad` |

Isolation: with Ann's contract, Bob's refund call failed with `Error(Contract, #15)` (not authorised), and his withdrawal could not be signed because it needs Ann's key.

Bug found and fixed here: the first version of the demo customer only remembered its last hour of payments, and paid Bob #1 a second time (`0xb3657421a97cb4b09516010c8b5399034054f3c3089ff991e48249647b6400c7`, credited as extra money in `d15d857b7adae8a89889bd98367093a997fcf75e88b9a4b8c1d7a4a88de1d642`). It now checks a full day for the exact invoice.

## /try in a browser with no wallet (24 December, testnet)

"Amara Studio", contract `CDEL7GMY3BOTK76YNF2ZAZBOKWWC47R5R4XIGTYQHFIM67NSUUBZNI7Y`.

| Step on the page | Tx |
|---|---|
| Your business account | `afb3a4d7913076cb56ea68a2bb1abd48e671e195f86cd79d6a96f1e8c7dfdada` |
| Your invoice (0.25) | `2f8f8327ccc5069daba3f9b975d3390dbd512016906ba34fc2b44a357250ab86` |
| Customer sent 0.30 on Base | `0x6862b21d4fb1547725c409a739532eaa116d1133d7b1452a4c0e5c8fd5517e0e` |
| Crossing to Stellar | `0xa4f00b66015eeff77efbd5955f5e6c1e0c93397579034dcd2dd3fd58a3272dd3` |
| Invoice paid | `fee092e6a5f16e971f2302f82f1817c130a5506da0dd3831e30bcd589a4092d5` |
| Extra money sent back, from Stellar | `0c2b3cbf9ecdb787bd3ec3f5b8479d52091881066fe409ef06ec3c74861c20a8` |
| Extra money arrived on Base | `0x83e88e855ad98e02bf0feef852aec8be9ea8513f6c1b13d39ed6d4af3907b6c2` |
| Invoice #2 (0.40), from Desk: a plain transfer of 0.41 on **Arbitrum Sepolia**, noticed by the open pay page | `0x8c9faa80679721c93ce2ee307768c73083a8ca825d9216384eafe8f9ea5169d5` |
| ... and moved to Stellar | `0x3052c8a05ca72cfdc0d96ed9fe47455c523c74ec24103a3fa27d5a0d7beb3082` |

## A business opened with a passkey, no wallet and no secret key (24 December, testnet)

The owner is a contract account that only the device's passkey can use (`contracts/passkey-account`). The device approves each call; the site's relay pays the network fee and signs nothing else. This run used Chrome with its built-in **virtual** authenticator, which makes real P-256 WebAuthn signatures but stands in for a fingerprint reader. It has not been run on a physical phone.

- Passkey account code: wasm `6f6228c98de55a39982aef661ea3f9a9a292a0b39795d4b62aac1cf1c4a467a3`, uploaded in `84e763ebd4594f231bb13699b147f1f5a01d5b38970fb01d9fa3082b160d0778`
- Passkey factory: `CDZ5F3P5MQRGIHQVME5ZCIVVZX3WDIU72EHXEBXQI6BHE6KV4AQAGIIR`, created in `955ea9d3f3805932fe4f744a8de8b03ae609134af2c773fe1000a5dd086623f0`
- Owner (passkey account): `CCO7QQY3DNQGR4GZ4YDSY6SH22TFECYZ4Y6F7UQD6TVMBZZURBTV7B2J`; its business: `CDW3JNTRDZEHWOWHMWFVE5U2URG7WSVV3QMAMZ4HY7TYTC2XKQZG6CD7`

| Chain | What | Tx |
|---|---|---|
| Stellar testnet | Business opened, approved by the passkey | `2efaa7272873b080d6d63a3d2ad8201fc726dfd974d57488dd8c4b1f3d87d388` |
| Stellar testnet | Invoice #1 created: 0.25 USDC, approved by the passkey | `f43ce01263f52a45a1b67e231467660fb2395ca790f1660dc9a4a15b7776051b` |
| Base Sepolia | Demo customer sends 0.30 USDC | `0x75c0aecc11fb36bc4923dcc5b2d0747ee102bf73748ddad3b6ff9a6ecaafd5b8` |
| Base Sepolia | Site flushes it into Circle CCTP | `0xd1bbd0e2f1c8b45f6ccbb2f36e6ccdac3ae92ed98b2dd29e653ea03d22b09441` |
| Stellar testnet | Site settles it | `69b1bc8dfd3a6d44556ff7d3df5dc86c691dd8d28aa5e2332fadb5e1b1200a5c` |
| Stellar testnet | Extra sent back, approved by the passkey | `4f6870be6eb2651405073a7c5b8fbae38e714613bdd34523a8649ef578b92116` |
| Base Sepolia | Refund arrives | `0x2fe87205626707003ed67034059c8f7ad1fea11d238d1103996e7207bf71e0dc` |
| Stellar testnet | A second, empty browser holding the same passkey finds the account from the chain and withdraws 0.10 USDC | `1fb60f4dc521d7abf7ffc2947c9a93eec87c8ce57252ac4683e500bf1951cba1` |

Refused by the relay or by Stellar: a withdrawal with no approval, an unsigned one, a forged signature, one borrowing the fee payer's approval, a USDC transfer, and an operator call.

The same flow was repeated on the live site at phone size (390 × 844), again with the virtual authenticator, including sign-in and a withdrawal from a second browser: business `CCMX3THLZMMUWURB2XE4RYWWEWDAJBSREX7KHJ6DA7PZS5L65IYJWPBT`, opened in `48a8a37862db318da23efce29c47a9061322b2734ffd30f45f4ce2603db033bb`, withdrawn in `8a30fc107d0759710558f521b5246e88cbc140ad0863be816fc5da40b129a1aa`.

## The kit and the example shop, with no relayer (24 December, testnet)

`examples/shop` running on its own. The shop watches its contract with the kit, sends itself a signed notification, and reads the invoice from Stellar before it marks an order paid. Business `CCUMOPCTMMREN22T7JZRVBGILSX5CQ6VMGPLPTWZ6VCP5VX7HEGE6XQB`, opened in `74d87a9b4336f7d2e67d3316ee9ef7116f48d2fb11bd23b337bb9b81d2752a21`.

| Order | Chain | What | Tx |
|---|---|---|---|
| Mug, 0.25 USDC | Stellar testnet | Invoice #1 created | `a52aac884540ab0a20658ad2ab1a515552ac30f05cc4bf4713fa9f0be834d03c` |
| | Base Sepolia | Demo customer sends 0.30 USDC | `0x38247957d2c78506143d354f8a7418994d9bf7b0d62a52cfde68d3ea5fd17221` |
| | Stellar testnet | Settled. Notified as `invoice.overpaid`, order paid about 17 seconds after the button was pressed | `48f9fa2140cb593a59e0ff5d5aa260be21909afb348130cb97b571a87aa47a1e` |
| Bowl, 0.35 USDC | Stellar testnet | 0.35 USDC sent straight to invoice #2's W address, with nobody looking at the order page | `f6b3011e85c709769e5e9368e4a6c51b0e283ba255d9516d20c881000d5a9e30` |
| | Stellar testnet | The sweep credits it. Notified as `invoice.paid`, order paid | `fe71126732be98fbb252c15dbf527be2c6d1bbb7afc29534bf2351588cd820b8` |

## `npm run demo` from a fresh clone (24 December, testnet)

Cloned into an empty folder and run with one command and no keys. Business `CBC4MIZYXFK45HCZSY4QBBBARBRQTYFQTGIMNYIPK6HRJYY7MSFJ4JUF`.

| Chain | What | Tx |
|---|---|---|
| Stellar testnet | Business opened | `4935aa75c773376173f34cf2841074dba64c231dd9ed0ebbcb593d91fa6defc6` |
| Stellar testnet | Invoice #1: 0.25 USDC | `1ca06bb61cc17c3414e86bb6e9b553cc4ed97b2bcd46862811153079e1dc367e` |
| Base Sepolia | Customer sends 0.30 USDC | `0x13fe9a0f80fe5ceb3a6ca2528a700155f531970a8d265aed22ae2248db6ba12a` |
| Base Sepolia | Moved into Circle CCTP | `0x995b9488349520dfd267254874d64376309d0f3edf5316c75e830c4f1cb5abf5` |
| Stellar testnet | Settled: paid, 0.049961 extra | `b9be3de94e4b819ca12d5a996077fdca5970cb0bab5099e0183b14b1fb77bf58` |
| Stellar testnet | Extra sent back | `9ecf7991ae69bb80eb42cae6455e7d0850ad95dbefb423f6d1fe72a4dc84cc52` |
| Base Sepolia | Refund arrives | `0x986b15cca3cf97cdf82ae8d22a3e2c126bf6f09cdb7228e7f7a937a100274fb0` |
| Stellar testnet | Business withdraws 0.25 USDC | `a99c1c0b27d0e5d0792cf508e67755ce413fcb171a08d2b376cd57dce83697cb` |

## Assistants that send, pay and check invoices, with x402 (24 December, testnet)

`contracts/agent-pay` is at `CDSI7CYC4NXRPDUHRMREKUNUBBXNIHKJ5T7WURAMTFACF4N7VH3YO6CT` (deployed in `e08fea8ee0cb50859c67b0b718dccb5d51d3bb0293e0ed59b6b19ce32c6ce7dc`, code hash `287003763268057c3f10ce79cb07312ca4175294cd84674adedd9b8112b80f32`). It moves an x402 payment and credits the invoice in one transaction.

`npm run demo:agents`: two assistants, each a separate MCP server with its own key. A script makes the calls; no AI model is involved. Studio `CCVDCDDCNBVW3MKYOD2BMW5JQ6QRFTNRWWR4SSSHNOTEA2525ZHW2KDZ`, supplier `CAO75WUMFORGPQOYYRF6YRG6OPQ6UPY6YHGKC3RIAUW3H35JL2NNPRFF`.

| Chain | What | Tx |
|---|---|---|
| Stellar testnet | The studio's invoice #1: 0.30 USDC | `c72b8dc929a24125ae505d4ca448d5a65167ed9e6acf9bc393818f283109cffc` |
| Base Sepolia | A customer sends 0.35 USDC | `0xc20cf0c54312855001edf286065bc5027f0b0c8d0c63e4a9c2335b512a5b2e5c` |
| Stellar testnet | The studio withdraws 0.30 to its own wallet | `284b27cbbdd471cab362c78e5c0f301f48f948e5d5e185d16915223b90d4700f` |
| Stellar testnet | The supplier's invoice #1: 0.20 USDC | `8e3e16d267ea18ea80746068ebb3d62f4c503a9219c7f9d390f42df0895b892a` |
| Stellar testnet | **The studio pays it with x402: transfer and credit in one transaction** | `f51c362cb53fae004c3aae228895e2b38e0b2c432ee1a749e3b0e2c56d0b059a` |

Two payments were refused before anything was signed: one above the maximum given for that payment, one above the daily limit.

`packages/mcp/attack.mjs` against the live endpoint (business `CDVI7ONFHHGM5DHJMWPXMBLAAGNHP5LS4XGHEIL4PLQBGTHXJOM5JCQN`). Refused: too little, a payment to someone else, nonsense, one payment used for a second invoice. Sending a used payment again took nothing more. Of two payments sent at the same moment, one was taken. The payer spent 0.02 USDC and 0.02 USDC was credited. The first version of the contract took both simultaneous payments and held the second as extra; this version refuses it. The accepted payment: `680209038bae56501bf4f75d7c66b9b1075044c359b875e6d2b61ee5352ba2aa`.

## Cash out to a bank through a Stellar anchor (24 December, testnet)

On the live site, in a phone-sized browser, with Stellar's public **test** anchor (`testanchor.stellar.org`) and made-up bank details. No real bank is involved. The sign-in is SEP-10 and the form is SEP-24, the open standards licensed anchors use. In both runs the page was reloaded halfway and carried on.

| Owner | What | Tx |
|---|---|---|
| Test key, business `CBUKWTLUCXTMDY3CFKFTJIEHD4TYXU65M56ASHFZL7MBDCO6OJA37LPG` | 1 USDC to the anchor. It reports `completed`: 0.90 USD paid out, 0.10 fee | `c012dea86779d400ed5ea7cf92a0dbd50e7f3a58ac94f8e8a95dbbd7f915c811` |
| Passkey, business `CDGMQV5EHOZ35EE7ZG4EAZ4TZIDVTMDIZGANXYKBUGJDZRHCN5JPX223` | The same, through a payout account made for it | `87487e85419adb98bdb0a7d99a363a8c2f9d94b8b2367039dd49b95b50afd56d` |

A direct payment from the contract to the anchor (`914aae2b3eb8e7eb59fae6c4fd92fb71f2546dc933a63238103d337b01fc8cde`) arrived, but the test anchor reported an error for it, so the site pays the anchor from an ordinary account.

## A payment whose page was closed (24 December, testnet)

The demo customer paid 0.15 USDC on Base Sepolia (`0x35b4caff57202a4ed7e46dd45df43c2c509db2af386b58f529e1c53609712108`) for invoice #1 of `CCN3BHXPIZHO2SVV6BQMSRZIRMSJ2XDGVDCTJ4Q3SCVH4D6CYJOKWF3C`, and no page or script asked about it again. The sweep found the deposit from the chain alone and sent it to Circle; its next run settled it. Until this change, money waiting at an address with a refund route stayed there until someone opened the invoice again.

The demo customer's payment now also sees itself through on the server. For invoice #1 of `CA2VMJLMUSFCUTOOBB6TJUQCCCUSZOXJMSCIOM4AU7ZUZEJ57ODNUJKK` it paid 0.15 USDC (`0xe86eefabb2c37ffc7959ad33ca519ddd4d1728931e06589c7e0cffce4eb7d127`), and nothing else was asked of the site. The contract showed it paid 33 seconds later.

## The example shop, from a fresh clone (24 December, testnet)

Cloned from GitHub, started with `npm run shop`, one mug bought in a browser. The order turned paid 24 seconds after the payment was sent.

| Chain | What | Tx |
|---|---|---|
| Stellar testnet | The shop opens its business `CAU6OQFKK362NAPECW5ZLTDNZFQPYXR455PAWLOG2IWVW4PCSUAMRLSJ` | `f2542c3dfcd3f8acd2f300c0131f55b630a190ba859a63670513a044fd3a5efa` |
| Stellar testnet | Invoice #1 | `d69872ede0c75f1a61c43e7a294faac97d1d2d3ea1693a79e038c7fb34ead235` |
| Base Sepolia | Customer sends 0.30 USDC | `0xc35faa0e274175b5da728e34f00ff3109744377bd5b66116d44d7d696efb57f8` |
| Stellar testnet | Paid, with a little extra | `a837c53dd47b145430e3f727a84b8e83966b3cb6f4e45d503547cbd10acfb30f` |

The demo customer's test money was topped up from Stellar testnet through Circle CCTP: burned in `76df0d9430a7e4bba57245aad9d9d13200426fcaca5047992b0394217e4297b5`, minted on Base Sepolia in `0xbd8b46553be669a2b0a273e1523322981d672294187570818917803463166f04`.

## Paid after the page was closed (24 December, testnet)

The pay page was opened in a browser, the payer's address entered, and the page closed. Only then was 0.15 USDC sent on Base Sepolia (`0x38398ae5feb1c55111bb6fa2c9d32b220b09b402670a173e65dfc412a783868a`) for invoice #1 of `CDDYBWP3V5XFR6AJJGDPTP6C75O66P6FQP5QJUMB6TSZDGJUUOP7E2WG`. Nothing else asked about it. The contract showed it paid 33 seconds later.

## Mainnet, settled by the hosted service (24 December)

The relayer on our computer was stopped first. The site did every step that isn't signed by the owner or the payer.

| Time (UTC) | Chain | What | Tx |
|---|---|---|---|
| 16:33:13 | Stellar | The owner issues invoice #3 for 0.90 USDC | `b6138d0b52f0eb2ddbcaf6e669ca076d7c0fcadabd07b85cf8c6278bfea2f0de` |
| 16:42:57 | Base | The payer sends 1.005072 USDC, by plain transfer, to `0xD94eA7567C099cbE4d3b77819994651435a57e05` | `0xc094333a4db4a970a7b0e6e8e969440017c3658cd4e44d16d27b0fd6ed10ab74` |
| 16:43:02 | Base | The hosted service moves it into Circle CCTP | `0x14b56996313b59cd2664b8dfc0baa48ef7dbe5cacd78b404ff371e617ffaf04e` |
| 16:43:13 | Stellar | 1.004942 USDC credited, 16 seconds after the payment. Overpaid | `4a594e433fca8933a86a8189abfd000c618e5e3a2c3b7b8fa2b1ee6c77e53c79` |
| 16:43:58 | Stellar | The owner sends back the extra 0.104942 USDC. Paid | `f9e2f243eb048426f43c8fc623a1c65fa1fac2222ef1c8ccf3b69eedb40944a2` |
| 16:44:09 | Base | It arrives in the payer's wallet, 11 seconds later | `0xa55cb33d515076350d05f61694dec8e5f45f86af8bceb8dc54d70971fa6bb9a7` |

## Mainnet opened to any business (25 December)

`contracts/landfall-factory` and `DepotFactoryV4` are the same code as on testnet: the factory's wasm is `611c8e2468be02c742ad93464f75cc4003bf75766046c7f3fd381979159f7ff1` on both, and `DepotFactoryV4` has the same address on both. Each account it opens runs the Landfall code already on mainnet, `5565240c...`.

- Account factory: `CCOQJD54LHPMHO6EFRISVINI7L6S6EZXFZOGTW5YPO3463DOUW2MDLPH`
- Deposit addresses on Base for every business: `0x36c4a8354eBf85da3E212BCd071E5fcd34e3876c`

| When (UTC) | Chain | What | Tx |
|---|---|---|---|
| 09:59:04 | Stellar | Upload the factory (7.01 XLM) | `ff6a5e8f31089d8373fd6273f264b7f6ade65f4982463915aef8ed2cd4b69297` |
| 09:59:14 | Stellar | Create it, wired to Circle's mainnet contracts (0.07 XLM) | `4159b4a65a0529cd7dd9ece1b701f97f74cecf1087aad6f69d97ed275d2e051f` |
| 25 Dec | Base | Deploy `DepotFactoryV4` | `0xd0f0229a92937a0f6ac90ec83ebb3ecb25357185da7a0b92052eb92b67fb6c49` |
| 10:02:54 | Stellar | A second account opened with one signature (0.136 XLM): `CBGVUVVGGV2EUMIEZVGWGSLE5RSRR5V63XXGXEZYQTRUGD5PIUPQJXPP` | `48b468892596832d0ce0f474b253fdf7acfb5898220db7e58ebc31627f30d528` |
| 10:04:34 | Stellar | It makes invoice #1 for 1 USDC, still unpaid | `627a00e3cc0538869afba43e566e9fdd3c0f00ce32bf92f645fcf6f7c1b18b85` |

That second account belongs to our own deploy key, not to a customer. It shows that opening works and what it costs. The first payment to a business that isn't ours is below.

### A tester opens a live business and gets paid (29 December)

A tester opened a business, Ifeanyi studio, on mainnet with their own wallet and paid the network fees themselves. They agreed to be named here. That they used the Varial app on a phone, for the withdrawal too, is what they told the builder; the chain can't show it.

| When (UTC) | What | Tx |
|---|---|---|
| 08:37:26 | The business opens (0.136 XLM): `CAK2NTNUKSOCJSO6YSYQHA3LXPL5NHWU5W2SJY2BQHZ5SHOYEFRZ3XYD` | `bd6297b987e60e44d2aa17f8d57b31e8d886ca9b62646e4bc35ccb67ec0b83df` |
| 08:38:26 | It makes invoice #1 for 1 USDC | `a9d999feebd3181864e1f53928f27479efb284d973027b84722414a9c4f47b00` |
| 08:56:09 | 1.04092 USDC reaches the invoice's address on Base | `0x48beed3bbe9a92fd4a442c476429342847fd6604f19c80cc4af98b39a64f644d` |
| 08:56:13 | The hosted service burns it on Base through CCTP | `0x5a9d83faccd42da7558a1669ee9ba6f2884e43a628597303ec1d2088cb4715c0` |
| 08:56:31 | 1.040785 USDC is minted on Stellar and credited to invoice #1 (0.064 XLM) | `1a41788be979e9162763c969adfc7b0d9214f56ca4247235089ee37df7892a73` |
| 09:46:12 | The business withdraws 1 USDC to its own wallet (0.0009 XLM) | `f81f495ead1a01dd159e8b204f5765308e47f92f06990851e30a7ba6c97d55c2` |

The invoice took 1 USDC, and the business now holds it in its own wallet. The other 0.040785 is still held as surplus, which only the business can decide to send back. The paying wallet, `0x6fa5b6d93e2539caea358518d3fe8f75418e5a1d`, is not one of ours. The tester says it belongs to one of their customers; the chain can't show who holds a wallet. No computer of ours took part: the site settled it.

We asked `DepotFactoryV4` on Base for the invoice's deposit address through two separate nodes. Both gave the address the pay page shows.

The same steps through the site were run on testnet with a wallet: account `CAWUXBBGKZBIXHPB56LWN5VIPASQ7ROOMVBPCAIXLQB5WQ6UBYUBWSB7`. A copy of the Landfall contract that our factory did not open, `CDFSBOWYCZWYBLTOPGIGWRGY5JRSELMNYPTJHQZP3YAJPUR5GNZ5TPMB` (`56c67149a69831d28d246415b5d4d26083202c15413a81dc8f6cbe52c946b3b9`), is refused by the pay page.

## Cancelling, and a counterfeit payment (25 December, testnet)

An invoice was made on /try and cancelled from Desk before anyone paid. Its pay page then said it was cancelled.

Separately, we made a worthless token that calls itself USDC ([FakeUsdc.sol](contracts/evm-depot/test/FakeUsdc.sol)) and sent 50 of it to the deposit address of invoice #8 of the demo contract, as a scammer would. The deposit contracts only move Circle's USDC, so it does nothing there. [/check](https://landfall-tau.vercel.app/check) reads the token's address and answers "This is fake money".

| Chain | What | Tx |
|---|---|---|
| Stellar testnet | `void_invoice` on invoice #1 of `CBHTQL6A7RHMKYQ7H4UCGRW6PORJCA4RXGBYBONCH3MEC3RP44AADF5I` | `8a70309fbd7e5f12c45c7b625e368102b0724c3d114c094653c70daa3eea2298` |
| Base Sepolia | Create the counterfeit token `0x7137c0689d0c9ed7d0d1fa22600da02c310a615a` | `0x2c4381bee015d4fa3b3f3bf661aec0d401f84db2e2d7f206f4d83ba2b0e2084d` |
| Base Sepolia | Send 50 of it to `0x3741Fb061Ea5Dd4aA56Eec3478Fb307826f21057` | `0x57d3acb9bd770d6989305fe4b96b859475e03e7acd611530ce4298112a26fbd6` |

## Seven attempts to take real money (repeat them yourself)

[/challenge](https://landfall-tau.vercel.app/challenge) asks a public Stellar node what the mainnet contract would do with seven attacks: a stranger or our own service withdrawing, taking over the account, and so on. The node enforces signatures and nothing is submitted, so there are no transactions to list. All seven are refused. An eighth, honest request is allowed, which shows the test isn't simply refusing everything.

## More Stellar wallets (28 December)

Five test invoices were paid from the pay page through the new wallet chooser, on testnet. Stand-in wallets answered in place of the real ones: they speak each wallet's own message format and sign with our test key. So this proves our side of the connection, not the real wallets' screens.

| Connection | Transaction |
|---|---|
| Albedo, phone-sized screen | `80e97a827ffbee30fd6abeb7bd0184331f690a1e45e3e6dd261859afeb882151` |
| xBull, phone-sized screen | `e522032c51c04ecc693862a04f804e006a93b3a9dcc971a2b1165c502e6aebd5` |
| Phone wallet app through WalletConnect, phone-sized page | `f030dd82cb61a1058d505062166f063360252fb2df883e410523165e05c40587` |
| Phone wallet app through WalletConnect, code shown on a computer | `29dced47d6d1bf33759f5f15ae3362d06259635d05abe563bac01aad4f89ece2` |
| Rabet, computer | `0c1a1320d9cd127b3cc99a380be5f711c2a69cb4b790ccd56bb0c38a73a970fa` |

The two WalletConnect payments (29 December) crossed WalletConnect's real network, with a test program in place of the phone app. On a real phone, our first link opened Varial but Varial ignored it, because it lacked the address Varial registered with WalletConnect. That is fixed and checked against the link rule in Varial's public source. With that fix the builder's phone connected to Varial. Signing then failed on the page after it was approved in the app; we fixed a fault that does this. About four hours after that fix, a tester signed twice on mainnet with the real Varial app on their phone, by their account. The builder's own phone has not been tried again. LOBSTR's phone app has not been tried.

A wallet that signed for the wrong network was refused, and nothing was sent. The real Varial extension opened its connect window from the chooser, and the real Albedo and xBull pages opened from it. LOBSTR, Hana, Klever, OneKey and Bitget Wallet follow their published interfaces and have not been tried with the real wallet.

## People who tried it (28 December)

Two people tried the test version. As passed on by the builder: fingerprint sign-up worked, and someone who doesn't use crypto finished the walkthrough, found it straightforward and saw nothing break. One of them also found that a Stellar wallet couldn't connect on a phone, which is why the wallet chooser above exists. We don't have the phone's model or their own words yet.
