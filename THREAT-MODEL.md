# Landfall threat model

Scope: the Soroban contract `contracts/landfall`, the EVM deposit contracts `contracts/evm-depot`, the relayer `services/relayer`, and the web app `apps/web`. The later additions (`landfall-factory`, `agent-pay`, `passkey-account`, the hosted service in `apps/web/src/app/api`, `packages/mcp`) are covered below; `agent-pay`, `passkey-account` and `packages/mcp` run on testnet only. Status: **not independently audited**. Mainnet use should stay at modest amounts.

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
| Circle (attesters, CCTP contracts) | attest and mint USDC | none (trusted; see below) |
| Hosted service | the same as the relayer. It is the operator of each business opened on the site and of the project's own contract | withdraw, create invoices, change owners |
| Fee relay (testnet) | pay the network fee for a call its owner has already approved | change the call, or approve anything |
| Assistant (`packages/mcp`) | everything its own test key can, through tools with a limit per payment and per day | pass its limits through the tools |
| Relayer | submit settlements, attributions and flushes | anything an "anyone" or the operator key cannot; it holds the operator key, so it is as trusted as the operator |

## Trust boundaries and assumptions
- **Circle is trusted** for USDC itself, attestation honesty and liveness. If attestation stops, cross-chain payments stop; Stellar-native routes keep working.
- **The operator key is trusted for attribution correctness.** W-address attribution is the only step where an off-chain reading (the transfer event's `to_muxed_id`) is turned into an on-chain credit. Bounds: amount ≤ unassigned, one use per reference, owner/operator auth only. Anyone can audit it against the SAC events.
- The pages hold no server keys. They read the chain and ask the wallet or passkey to sign. A quick-start test key, and a passkey owner's payout account during a cash-out, are kept in the visitor's own browser, on testnet only.
- **The hosted service has two keys for each network**, in the host's encrypted settings: the operator's, and one that only pays gas on other chains. If the operator's leaked, unassigned money could be credited to the wrong invoice, and extra money could be sent to the wrong Stellar address (`refund_stellar` takes any address). The money that paid invoices could not be withdrawn. If a gas key leaked, its gas money could be taken (and, on testnet, the demo customer's test USDC). The owner can remove the operator at any time.
- **Test and real money use separate keys and settings**, passed explicitly through the code. The demo customer, x402 and the fee relay only ever use the test ones. On both networks the service acts only for contracts opened by Landfall's factory and for the project's own, and refuses every other. On mainnet the site never holds or uses an owner's key: the owner's wallet signs.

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
| T15 | An x402 payment arrives without its invoice, is replayed, or pays twice | `agent-pay` transfers and credits in one transaction, refuses more than is due, and uses the payer's one-time approval as the reference | `agent-pay` |
| T16 | The fee relay is used to act for someone else, or as a free service | Every approval must carry its own signature; only calls to Landfall contracts and factories are carried; Stellar checks each signature | `lib/server/relay.ts` |
| T17 | Someone registers another person's passkey id first, with their own key | The browser checks the account's public key before using it | `lib/passkey.ts` |
| T18 | An invoice's words are guessed from its on-chain hash | A 128-bit random key is hashed with them and travels only in the link's fragment | `privateWords` |
| T19 | Text in an invoice tells an assistant to pay more | Tools read only the contract and number from a link; limits are checked in code against what will be signed | `packages/mcp/wallet.js` |
| T20 | The bank partner's sign-in request is really a payment | The SEP-10 challenge is checked against the partner's published key, network and domain before it is signed | `lib/cashout.ts` |
| T21 | A customer sends a doctored screenshot, a counterfeit "USDC", or a payment made to someone else | `/check` reads the payment from the chain: the token must be Circle's, the recipient must be one of this account's addresses, and a payment on the other network is never a yes | `lib/check.ts` |
| T22 | A receipt or proof of income is built on a look-alike contract that reports false payments | Before showing amounts as checked, the page asks whether the account was opened by Landfall's factory or is the project's own; otherwise it warns | `isGenuine` |
| T23 | A proof-of-income link is edited, lists an invoice twice, or invents one | Amounts and dates come from the chain, not the link. Descriptions must match their fingerprint. Repeats are counted once | `lib/statement.ts` |
| T24 | A payment link points at a contract that only looks like Landfall's, and keeps the money | The pay page asks the factory who opened the account, and shows no address and no way to pay if nobody did | `isGenuine`, Pay page |
| T25 | A business's deposit address pays someone else, because two factories run on Base mainnet | One function picks the factory from the account alone; tests pin it for our account and for others | `depotFor` |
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
- Money sent to a deposit address with a refund route, from a different address than the one it refunds to, is found only while the invoice's page is open, and for four minutes after it closes. On mainnet that is true of every address with a refund route, unless `services/relayer` is also running: far too much USDC moves there to read every transfer. Anyone can move it on (`npm run flush`), or the payer can withdraw it. The sweep looks back three hours on testnet.
- Someone could waste the hosted service's fee money with many tiny payments. Anything under 0.01 USDC (0.10 on mainnet) is left where it is, and each settlement costs between 0.03 and 0.06 XLM. If the fee money runs out, payments wait; none are lost.
- A proof-of-income link shows that money arrived, not who sent it or who owns the account. Someone could pay their own invoices. The page says so.
- The $1 to $100 limit on real-money invoices is a rule of the site, not of the contract. Someone calling the contract directly can go past it.
- A passkey account has no recovery. If the passkey is lost and not synced, the account is lost.
- Two parties paying one invoice at the same moment by plain transfer are both accepted; the second becomes extra money.
- An assistant that can read files on its computer could read its own key. It holds test money only.
- The bank cash-out uses Stellar's public test anchor. A real one adds trust in that company and its identity checks.
- Amounts and addresses are public. We considered zero-knowledge proofs and left them out: a proof about an amount hides nothing while the USDC transfer beside it shows the same amount.
