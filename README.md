# Landfall

**One invoice, every chain, no memo: settled, reconciled and refundable on Stellar.**

Landfall turns an invoice into an on-chain object on Stellar that any chain can pay:

- **From another chain:** Circle CCTP v2. Landfall is the mint recipient *and* the only allowed caller, and the invoice id travels in the hook data, so settlement and reconciliation are one transaction (`settle_cctp`).
- **From any Stellar wallet or exchange:** every invoice has its own **W address** (Protocol 30 / CAP-84 muxed contract address). No memo. The transfer event's `to_muxed_id` identifies the invoice.
- **From a connected wallet:** one signed `pay` call.

Overpayments become reserved surplus and can be refunded on Stellar or **burned back to the payer's own chain** through CCTP (`refund_cctp`).

**Live site:** https://landfall-tau.vercel.app · **Mainnet contract:** `CDQDZ4RISU3XMMEXQGJPZKHQI2WPDEA7IYJQLWDBX2KNF54OWR5K3BBL` · **Testnet contract:** `CCUW74VFMZNN52XYMT6GFK24S5FATTFRKSRM2M4FUK5YWZUJRTPYM4SO`

## Status (honest)

| Piece | State |
|---|---|
| Soroban contract (invoices, pay, CCTP settle, attribute, refunds, withdraw, roles) | Done, 23 tests including a 200-step randomized invariant, clippy clean |
| Testnet deployment + real payments (direct, partial, W-address + attribution, replay rejection) | Done, see [docs/EVIDENCE.md](docs/EVIDENCE.md) |
| Website: landing, Desk, Pay (Freighter), Receipt, Network, docs, FAQ | Done, all data read live from chain |
| Base Sepolia → Stellar CCTP payment, refund back to Base Sepolia | Done on testnet: 12 USDC in, invoice Overpaid, 1.99844 refunded to Base, see [docs/EVIDENCE.md](docs/EVIDENCE.md) |
| CCTP scripts (`services/relayer`: pay, settle, receive refund, flush, demo) | Done |
| Automatic relayer: flushes deposit addresses, settles CCTP burns, attributes W transfers, idempotent | Done, proven hands-off on testnet |
| EVM per-invoice deposit address (`DepotFactory` + CREATE2 `InvoiceDepot`, immutable, ownerless) | Done: Foundry tests + fuzz + fork tests against Circle's real contracts; factory `0xcFAC1b7A0ecc27041D9CFBa572182Bf3D62CBd59`, the same address on Base, Base Sepolia and Arbitrum Sepolia. Paid and refunded end to end on Base (mainnet) and Arbitrum Sepolia (testnet). With the first (v1) factory, a plain 3 USDC transfer → invoice #6 settled 23 s later, surplus refunded to Base |
| Mainnet | Live with real USDC: 1.10 USDC sent on Base settled into invoice #1 on Stellar 25 s later, and the 0.099857 overpayment was refunded to the payer on Base. A plain 1 USDC transfer to invoice #2's W address was credited automatically 10 s later. See [docs/EVIDENCE.md](docs/EVIDENCE.md). Unaudited, small amounts only |

## Repository

```
contracts/landfall/   Soroban contract (Rust, soroban-sdk 30)
contracts/evm-depot/  Foundry: DepotFactory + per-invoice CREATE2 deposit address
services/relayer/     Relayer loop (flush, settle, attribute) + CCTP scripts + one-command demo
apps/web/             Next.js site (static, live chain reads)
docs/                 Evidence log, threat model, design research
```

## Run it

```bash
cargo test -p landfall        # contract tests
(cd contracts/evm-depot && forge install foundry-rs/forge-std --no-git && forge test)   # EVM deposit-address tests (add --fork-url https://sepolia.base.org for the fork test)
stellar contract build        # wasm (≈21.5 KB)
cd apps/web && npm install && npm run dev
```

## Trust model (short)

Enforced on-chain: destination domain, caller and recipient checks on every CCTP message; credit equals the measured balance change; no double credit (Circle nonce plus a one-time attribution reference); withdrawals capped at money applied to invoices; unknown or bad invoice ids never revert a settlement, so the money stays unassigned instead.
Trusted: Circle for USDC and CCTP; the owner/operator keys for attribution and refunds (the operator cannot withdraw).
Not audited.

License: Apache-2.0.
