# Landfall threat model

Scope: the Soroban contract `contracts/landfall`, the EVM deposit contracts `contracts/evm-depot`, the relayer `services/relayer`, and the web app `apps/web`. Status: **unaudited**. Mainnet use should stay at small amounts.

## Assets
1. USDC held by the Landfall contract on Stellar, split into **available** (applied to invoices, owner-withdrawable), **held** (overpayment surplus, refundable only) and **unassigned** (received but not yet matched).
2. USDC in flight: sitting in an EVM deposit address, or burned on a source chain and not yet minted on Stellar.
3. Invoice records: amount, status, the running totals, and the refund route.

## Actors
| Actor | Can | Cannot |
|---|---|---|
| Owner (ideally a passkey smart account) | create/void invoices, withdraw ≤ available, set operator, transfer ownership | withdraw surplus or unassigned money |
| Operator ("clerk") | attribute unassigned money, refund surplus | withdraw, change roles |
| Payer | pay, send to a W address or deposit address, burn via CCTP; withdraw from their own deposit address before a flush if they set a refund address | anything else |
| Anyone | call `settle_cctp`, flush deposit addresses, read everything | redirect funds: all destinations are fixed by the contracts |
| Circle (attesters, CCTP contracts) | attest and mint USDC | — (trusted; see below) |
| Relayer | submit settlements, attributions and flushes | anything an "anyone" or the operator key cannot; it holds the operator key, so it is as trusted as the operator |

## Trust boundaries and assumptions
- **Circle is trusted** for USDC itself, attestation honesty and liveness. If attestation stops, cross-chain payments stop; Stellar-native routes keep working.
- **The operator key is trusted for attribution correctness.** W-address attribution is the only step where an off-chain reading (the transfer event's `to_muxed_id`) is turned into an on-chain credit. Bounds: amount ≤ unassigned, one use per reference, owner/operator auth only. Anyone can audit it against the SAC events.
- The web app holds no keys and no state; it reads the chain and asks the wallet to sign.

## Threats and mitigations

| # | Threat | Mitigation | Where |
|---|---|---|---|
| T1 | Forged or replayed CCTP message credits an invoice | Circle's transmitter verifies attestation signatures and the nonce; Landfall calls `receive_message` itself, then credits only the **measured balance change** | `settle_cctp` |
| T2 | A valid message meant for someone else is settled through Landfall | Before calling Circle, check destination domain = 27, destinationCaller = Landfall, mintRecipient = Landfall | `settle_cctp` |
| T3 | Someone else completes a message meant for Landfall and the funds are stranded | destinationCaller = Landfall, so only Landfall can complete it | hook construction (`cctp-pay`, `DepotFactory`) |
| T4 | Bad hook (unknown, void or garbled invoice) reverts and strands the minted funds | Never revert on hook problems: the money stays **unassigned** and can be attributed later | `settle_cctp`, `parse_hook` |
| T5 | Double credit of one W transfer | `attribute` stores each reference; the relayer uses sha256(event id) and also honours legacy tx-hash references; amount ≤ unassigned | `attribute`, relayer |
| T6 | Owner drains customer funds (surplus or unassigned) | `withdraw` capped at `available`; surplus is only reachable through refunds | `withdraw`, `refund_*` |
| T7 | Refund sent to an attacker | CCTP refunds go only to the route that arrived in the original payment's hook; Stellar refunds need owner/operator auth and are bounded by surplus | `refund_cctp`, `refund_stellar` |
| T8 | Reentrancy or inconsistent state during refund | Invoice and totals are written **before** the external burn; burns are rounded down to CCTP's 6-decimal units | `refund_cctp` |
| T9 | Flusher of a deposit address burns the payer's money in fees | `DepotFactory` caps `maxFee` at an immutable bound (2 bps); standard finality must use fee 0 | `DepotFactory.flush` |
| T10 | Deposit address funds stuck (CCTP paused, wrong token) | If the payer set a refund address, they can `withdraw` any token from their depot before a flush | `InvoiceDepot.withdraw` |
| T11 | Admin key compromise on EVM side | There is none: factory and depots are immutable, ownerless and not upgradeable | `contracts/evm-depot` |
| T12 | Fee deduction leaves invoices short | Fast-transfer fees come off the top; the client grosses up the burn, and any shortfall shows as Partial and can be completed by any route | `pay:cctp`, Pay page |
| T13 | Operator key compromise | Can mis-attribute unassigned money or refund surplus to the payer's recorded route or a Stellar address; cannot withdraw. Rotate with `set_operator` | roles |
| T14 | Phishing UI shows a wrong W address | The W address is derived client-side from the published contract id; receipts link to the explorer for independent checks | web |

## Invariants (tested)
- `balance ≥ available + held`
- `unassigned = balance − available − held`
- per invoice: `received = applied + surplus + refunded`

The contract tests run a 200-step randomized sequence over all entry points and check these after every step.

## Known limits
- Not audited. W-address attribution depends on the operator key.
- CCTP refunds need a refund route in the hook; otherwise refunds are Stellar-only.
- Dust below 0.000001 USDC can't be burned through CCTP and stays on Stellar.
- Exchange withdrawals to a deposit address with a refund route won't be auto-flushed unless the sender is the refund address; the payer or anyone can flush manually (`npm run flush`).
