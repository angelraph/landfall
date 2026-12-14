# On-chain evidence (Stellar testnet)

Every line can be checked on stellar.expert/explorer/testnet. Nothing is simulated.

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

Still to prove: the EVM per-invoice deposit address (flush), and an automatic relayer loop.
