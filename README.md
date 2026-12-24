# Landfall

**Get paid in dollars from anywhere. Know who paid. Send back what's extra.**

A business sends one link. The customer pays in USDC from the network or app they already use. The money lands on Stellar, the right invoice marks itself paid, and an overpayment can go back to the network it came from. No memo, and no wallet to connect.

**[Try it now](https://landfall-tau.vercel.app/try)** (a minute, no wallet, test money) · **[For judges](JUDGE.md)** · **[Verify every claim](https://landfall-tau.vercel.app/verify)**

## How to run

You need Node 20 or newer. No keys and no configuration:

```bash
npm run demo          # a business is paid from Base, refunds the extra and withdraws: real testnet transactions
npm run demo:agents   # two AI-assistant servers invoice and pay each other with x402
npm run shop          # an example shop at http://localhost:4100
```

The website: `cd apps/web && npm install && npm run dev`, then http://localhost:3000. It reads live data without any setup. Its `/api` routes, which move payments along, need keys described in [`.env.example`](apps/web/.env.example).

## How it works

Every invoice can be paid in several ways. All of them end in one contract that knows what each dollar is for.

| The customer has | They send to | What marks the invoice paid |
|---|---|---|
| USDC on Base or Arbitrum | The invoice's own deposit address, by plain transfer | Circle CCTP mints it on Stellar inside `settle_cctp`, which reads the invoice number from Circle's message |
| Any Stellar wallet or exchange that supports W addresses | The invoice's own W address (CAP-84) | `attribute`, from the number in the transfer event |
| A connected Stellar wallet | One signed `pay` call | The same call |
| Software with an x402 client (testnet) | `/api/x402/{contract}/{invoice}` | `agent-pay`: transfer and credit in one transaction |

Extra money is held apart from the business's own. It can only be returned: on Stellar, or through CCTP to the address that paid.

## What is live

| Piece | Mainnet | Testnet |
|---|---|---|
| Invoices, W addresses, payment from Base and refund to Base | Yes: [paid with real USDC](docs/EVIDENCE.md) | Yes |
| Payment from Arbitrum | | Yes |
| Any business opens its own contract, with a passkey or a quick test key | | Yes |
| Hosted settlement, with a sweep for closed pages | Yes, for the project's own contract | Yes |
| Developer kit, signed notifications, example shop | Reading, addresses, notifications | Yes |
| AI assistants (MCP) and x402 | | Yes |
| Bank cash-out (SEP-10, SEP-24) | | With Stellar's public test anchor: no real bank |

Landfall has not been independently audited. We recommend modest amounts on mainnet.

- Mainnet contract: `CDQDZ4RISU3XMMEXQGJPZKHQI2WPDEA7IYJQLWDBX2KNF54OWR5K3BBL`
- Testnet contract: `CCUW74VFMZNN52XYMT6GFK24S5FATTFRKSRM2M4FUK5YWZUJRTPYM4SO`
- Testnet factory, for any business: `CAIPV4PN5N5IRYGMV3EP5ADDFBYCLBQ2QB3I3ABXLIXDFPOMRSH4YHWY`

## What's in here

```
contracts/landfall/          Invoices, settlement, refunds, withdrawal (Soroban, Rust)
contracts/landfall-factory/  Opens a separate Landfall contract for each business
contracts/agent-pay/         Pays an invoice with an x402 payment in one transaction
contracts/passkey-account/   An account only a device's passkey can use, and passkey-factory/ to open them
contracts/evm-depot/         A deposit address per invoice on EVM chains (Solidity, Foundry)
services/relayer/            Settles, credits and notifies. Run your own, or use the hosted service on testnet
packages/sdk/                Developer kit: invoices, addresses, signed notifications
packages/mcp/                Lets AI assistants send, check and pay invoices
examples/shop/               A small shop built with the kit, and the one-command demo
apps/web/                    The site: static pages that read the chain live
docs/                        Every on-chain proof, the threat model, design notes
```

## Run the tests

```bash
cargo test                                              # Soroban contracts (Rust with the wasm32v1-none target)
cd contracts/evm-depot && forge install foundry-rs/forge-std --no-git && forge test
cd services/relayer && npm install && npm test
cd packages/sdk && npm install && npm test
cd packages/mcp && npm install && npm test
cd apps/web && npm install && npm run lint && npm run build
```

[GitHub runs all of these](https://github.com/angelraph/landfall/actions/workflows/ci.yml) on every push. It also rebuilds the main contract and checks that it is byte for byte the one on mainnet.

## Trust, in short

- **Enforced by the contract:** only Circle's message for this contract is accepted. The credit equals the measured change in balance. No payment is credited twice. Only the owner withdraws, and only money that paid an invoice. A bad invoice number never strands money: it stays unassigned.
- **Trusted:** Circle, for USDC and CCTP. The operator key, for crediting plain Stellar transfers and returning extra money. It can't withdraw, and the owner can remove it.

Details: [docs/THREAT-MODEL.md](docs/THREAT-MODEL.md). Built for Stellar Hacks: Full Orbit. License: Apache-2.0.
