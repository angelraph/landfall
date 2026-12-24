# On-chain evidence

Every line can be checked on an explorer. Nothing is simulated.

## Stellar mainnet and Base mainnet

Unaudited: small amounts only.

- Landfall: `CDQDZ4RISU3XMMEXQGJPZKHQI2WPDEA7IYJQLWDBX2KNF54OWR5K3BBL` (stellar.expert/explorer/public), owner `GAJLCQNDXJKUHV3ND6BDARIXC4RLGN62ZPHLW6JVIQZGZIY3DOFNZHCT`
- Wasm sha256 `5565240c75336e90b51781e06e0abe2bb04106be72a8fbdfa21af873ab694b09`: the output of `stellar contract build` (CLI 30.0.1, Rust 1.96.0) on this repository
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
