# Landfall

**Get paid in dollars from anywhere. Know who paid. Send back what's extra.**

A business sends one link. The customer pays in USDC from the network or app they already use. The money lands on Stellar, the right invoice marks itself paid, and an overpayment can go back to the network it came from. No memo, and no wallet to connect.

**[Live app](https://landfall-tau.vercel.app)** · **[Try it, no wallet](https://landfall-tau.vercel.app/try)** · **[Demo video](https://youtu.be/4HFCXebZkVg)** · **[For judges](JUDGE.md)** · **[Verify every claim](https://landfall-tau.vercel.app/verify)** · **[Submission](SUBMISSION.md)** · **[Internal review](AUDIT.md)**

[![CI](https://github.com/angelraph/landfall/actions/workflows/ci.yml/badge.svg)](https://github.com/angelraph/landfall/actions/workflows/ci.yml) [![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-0B3D91)](LICENSE)

[![Watch the demo video](media/video.png)](https://youtu.be/4HFCXebZkVg)

*You Got Paid. But Who Sent It? Meet Landfall on Stellar. The video uses the live site and real transactions.*

Built for Stellar Hacks: Full Orbit.

## At a glance

| | |
|---|---|
| **For** | Freelancers, studios, exporters and shops that are paid in digital dollars |
| **Problem** | Money arrives with no name on it, people forget the memo, and extra money is hard to return |
| **Answer** | Every invoice has its own address on every network |
| **Real payments** | Three invoices paid on mainnet. The latest was marked paid 16 seconds after the customer sent USDC on Base |
| **Refunds** | The extra was back in the payer's wallet on Base 11 seconds after the owner approved it |
| **Same code** | GitHub rebuilds the contract on every push and compares it, byte for byte, with the one on mainnet |
| **Try it** | About a minute in a browser, or `npm run demo` in a clone. No keys |

## Contents

[The idea in one minute](#the-idea-in-one-minute) · [Live on mainnet](#live-on-mainnet) · [Why Landfall](#why-landfall) · [Product tour](#product-tour) · [How it works](#how-it-works) · [Architecture](#architecture) · [Security](#verification-and-security) · [What runs where](#what-runs-where) · [Build log](#build-log) · [How to run](#how-to-run) · [Developer kit](#using-the-developer-kit) · [Layout](#repository-layout) · [Documents](#documents) · [Limits](#limits)

## The idea in one minute

Ada runs a design studio. Three clients owe her 50 dollars each. One pays from an exchange, one from a wallet on Base and one from a Stellar wallet. Three payments of 50 arrive, and none of them says who it's from.

With Landfall, each client gets a link to their own invoice, and each invoice has its own address. Whatever lands there belongs to that invoice. If a client sends 60, the extra 10 is set aside. Ada can't spend it by accident. She presses one button and it goes back.

## Live on mainnet

| Contract | Address |
|---|---|
| Landfall, on Stellar | [`CDQDZ4RISU3XMMEXQGJPZKHQI2WPDEA7IYJQLWDBX2KNF54OWR5K3BBL`](https://stellar.expert/explorer/public/contract/CDQDZ4RISU3XMMEXQGJPZKHQI2WPDEA7IYJQLWDBX2KNF54OWR5K3BBL) |
| Deposit addresses for it, on Base | [`0xcFAC1b7A0ecc27041D9CFBa572182Bf3D62CBd59`](https://basescan.org/address/0xcFAC1b7A0ecc27041D9CFBa572182Bf3D62CBd59) |
| Opens an account for any business, on Stellar | [`CCOQJD54LHPMHO6EFRISVINI7L6S6EZXFZOGTW5YPO3463DOUW2MDLPH`](https://stellar.expert/explorer/public/contract/CCOQJD54LHPMHO6EFRISVINI7L6S6EZXFZOGTW5YPO3463DOUW2MDLPH) |
| Deposit addresses for every business, on Base | [`0x36c4a8354eBf85da3E212BCd071E5fcd34e3876c`](https://basescan.org/address/0x36c4a8354eBf85da3E212BCd071E5fcd34e3876c) |

One invoice from start to finish, on 24 December, with our own computer switched off:

| Time (UTC) | What | Transaction |
|---|---|---|
| 16:42:57 | The customer sends 1.005072 USDC on Base for a 0.90 invoice | [Base `0xc094333a…`](https://basescan.org/tx/0xc094333a4db4a970a7b0e6e8e969440017c3658cd4e44d16d27b0fd6ed10ab74) |
| 16:43:13 | Stellar marks the invoice paid, with 0.104942 extra | [Stellar `4a594e43…`](https://stellar.expert/explorer/public/tx/4a594e433fca8933a86a8189abfd000c618e5e3a2c3b7b8fa2b1ee6c77e53c79) |
| 16:43:58 | The owner sends back the extra | [Stellar `f9e2f243…`](https://stellar.expert/explorer/public/tx/f9e2f243eb048426f43c8fc623a1c65fa1fac2222ef1c8ccf3b69eedb40944a2) |
| 16:44:09 | It is in the customer's wallet | [Base `0xa55cb33d…`](https://basescan.org/tx/0xa55cb33d515076350d05f61694dec8e5f45f86af8bceb8dc54d70971fa6bb9a7) |

Every other proof is in [EVIDENCE.md](EVIDENCE.md).

## Why Landfall

| When this happens | Usually | With Landfall |
|---|---|---|
| The customer forgets the memo | You search and guess | There is no memo. The address is the invoice |
| They pay from another network | They have to move the money first | They send it from Base, and it arrives on Stellar |
| They pay too much | You ask for an address and hope it's right | The extra is held apart, and the way back came with the payment |
| They say "I've paid" and send a screenshot | You trust it, or you don't | You paste the payment code and get an answer |
| Someone asks what you earn | You send a PDF they can't check | You send a link their own browser checks |

## Product tour

**The pay page** asks one question: where is your money?

![The pay page](media/screens/pay.png)

**Desk** shows who paid, what's yours and what to send back.

![Desk](media/screens/desk.png)

**Check a payment** reads the public record, not the screenshot. Here it catches a token that only calls itself USDC.

![Check a payment](media/screens/check.png)

**Proof of income** turns the invoices you choose into one link. It says what it proves, and what it doesn't.

![Proof of income](media/screens/statement.png)

**Try to steal it** runs seven attacks on the live mainnet contract, including with our own service's key.

![Try to steal it](media/screens/challenge.png)

## How it works

Every way of paying ends in one contract that knows what each dollar is for.

![A payment from Base: the customer sends USDC to the invoice's address, the service moves it through Circle CCTP, and Landfall receives it and marks the invoice in one Stellar transaction](media/payment.png)

| The customer has | They send to | What marks the invoice paid |
|---|---|---|
| USDC on Base or Arbitrum | The invoice's own deposit address, by plain transfer | Circle CCTP mints it on Stellar inside `settle_cctp`, which reads the invoice number from Circle's message |
| Any Stellar wallet that supports W addresses | The invoice's own W address (CAP-84) | `attribute`, from the number in the transfer event |
| A connected Stellar wallet | One signed `pay` call | The same call |
| Software with an x402 client (testnet) | `/api/x402/{contract}/{invoice}` | `agent-pay`: transfer and credit in one transaction |

1. **The address exists before anyone pays.** On Base it is calculated from the invoice and the refund address (CREATE2). On Stellar it is a muxed contract address, new in Protocol 30.
2. **Settling is bookkeeping.** Landfall is the only one allowed to complete Circle's message. The transaction that creates the USDC also marks the invoice.
3. **A mistake never strands money.** If the invoice number is unknown, the money is kept as "not matched yet" until the business assigns it.
4. **Extra money can only go back.** The contract won't let the owner withdraw it.

## Architecture

![People use the site, which reads the Landfall contract on Stellar. Payments from Base go through a deposit address and Circle CCTP into the same contract](media/architecture.png)

| Part | What it does |
|---|---|
| [`contracts/landfall`](contracts/landfall) | Invoices, settlement, refunds and withdrawal |
| [`contracts/landfall-factory`](contracts/landfall-factory) | Opens a separate contract for each business |
| [`contracts/evm-depot`](contracts/evm-depot) | A deposit address for each invoice on Base and Arbitrum |
| [`contracts/passkey-account`](contracts/passkey-account), [`passkey-factory`](contracts/passkey-factory) | An account that only a fingerprint, face or security key can use |
| [`contracts/agent-pay`](contracts/agent-pay) | Pays an invoice with x402 in one transaction |
| [`apps/web`](apps/web) | The site, whose pages read the chain live, and the hosted service |
| [`services/relayer`](services/relayer) | The same work as the hosted service, to run yourself |
| [`packages/sdk`](packages/sdk), [`packages/mcp`](packages/mcp) | The developer kit, and tools for AI assistants |

## Verification and security

| Check | Result |
|---|---|
| Soroban contracts | 47 tests, no Clippy warnings, and a random 200-step sequence that checks every balance |
| Deposit contracts | 31 Foundry tests |
| Relayer, kit, assistants, site | 27 tests |
| Source against mainnet | [Rebuilt and compared on every push](https://github.com/angelraph/landfall/actions/workflows/ci.yml) |
| Every on-chain claim | [Checked again in your browser](https://landfall-tau.vercel.app/verify) |

- **Enforced by the contract:** only Circle's message for this contract is accepted. The credit equals the measured change in balance. No payment is credited twice. Only the owner withdraws, and only money that paid an invoice.
- **Trusted:** Circle, for USDC and CCTP. The operator key, for crediting plain Stellar transfers and returning extra money. It can't withdraw, and the owner can remove it.

Landfall has not been independently audited. The site keeps live invoices to $100 for now; the contract itself has no such limit. Our own review, with every problem we found and fixed, is in [AUDIT.md](AUDIT.md), and the threats are in [THREAT-MODEL.md](THREAT-MODEL.md).

## What runs where

| | Mainnet | Testnet |
|---|---|---|
| Invoices, W addresses, payment from Base and refund to Base | Yes | Yes |
| Hosted settlement | Yes | Yes, with a sweep for closed pages |
| Check a payment, proof of income | Yes | Yes |
| Any business opens its own contract | With a Stellar wallet. Early access: invoices from $1 to $100 | With a passkey or a quick test key |
| Payment from Arbitrum | | Yes |
| AI assistants (MCP) and x402 | | Yes |
| Developer kit, signed notifications, example shop | Kit and notifications | Yes |
| Bank cash-out (SEP-10, SEP-24) | | With Stellar's public test anchor: no real bank |

- Testnet contract: `CCUW74VFMZNN52XYMT6GFK24S5FATTFRKSRM2M4FUK5YWZUJRTPYM4SO`
- Testnet factory, for any business: `CAIPV4PN5N5IRYGMV3EP5ADDFBYCLBQ2QB3I3ABXLIXDFPOMRSH4YHWY`

## Build log

| Date (2026) | What was finished |
|---|---|
| 14 December | The contract, the first site, and a payment from Base to Stellar and back on testnet |
| 15 December | A deposit address for each invoice, the threat model, the first one-command demo |
| 23 December | One factory address on every network, and a page that checks its own claims |
| 24 December | Mainnet. Any business on testnet, passkeys, hosted settlement, the kit and shop, AI assistants and x402, test bank cash-out |
| 25 December | Plain words across the site, check a payment, proof of income, try to steal it, cancelling and sharing invoices. Mainnet opened to any business with a Stellar wallet |

The [changelog](https://landfall-tau.vercel.app/changelog) has every step with its commit.

## How to run

You need Node 20 or newer. No keys and no configuration:

```bash
git clone https://github.com/angelraph/landfall && cd landfall
npm run demo          # a business is paid from Base, refunds the extra and withdraws: real testnet transactions
npm run demo:agents   # two AI-assistant servers invoice and pay each other with x402
npm run shop          # an example shop at http://localhost:4100
```

The website: `cd apps/web && npm install && npm run dev`, then http://localhost:3000. It reads live data without any setup. Its `/api` routes, which move payments along, need keys described in [`.env.example`](apps/web/.env.example).

### Run the tests

```bash
cargo test                                              # Soroban contracts (Rust with the wasm32v1-none target)
(cd contracts/evm-depot && forge install foundry-rs/forge-std --no-git && forge test)
(cd services/relayer && npm install && npm test)
(cd packages/sdk && npm install && npm test)
(cd packages/mcp && npm install && npm test)
(cd apps/web && npm install && npm run lint && npm test && npm run build)
```

GitHub runs all of these on every push.

## Using the developer kit

The kit creates invoices, works out their addresses and checks signed notifications. It isn't on npm yet: copy [`packages/sdk`](packages/sdk) into your project, or see how [`examples/shop`](examples/shop) uses it. The [guide](https://landfall-tau.vercel.app/integrate) has each step.

## Repository layout

```
contracts/         Soroban contracts (Rust), and evm-depot for Base and Arbitrum (Solidity)
apps/web/          The site and the hosted service (Next.js)
services/relayer/  Settles, credits and notifies: run your own
packages/          sdk, the developer kit, and mcp, for AI assistants
examples/shop/     A small shop built with the kit, and the one-command demo
media/             Pictures for this page, and everything the demo video is made from
```

## Documents

| Document | What's in it |
|---|---|
| [JUDGE.md](JUDGE.md) | Check Landfall in three minutes |
| [EVIDENCE.md](EVIDENCE.md) | Every on-chain proof, with its hash |
| [AUDIT.md](AUDIT.md) | Our own review: problems found, fixes, what's open |
| [THREAT-MODEL.md](THREAT-MODEL.md) | Who can do what, and what is trusted |
| [LAUNCH.md](LAUNCH.md) | What is left before real customers |
| [SUBMISSION.md](SUBMISSION.md) | The hackathon entry |
| [DESIGN.md](DESIGN.md) | The products we studied before designing the site |
| [AGENTS.md](AGENTS.md) | How to work on this code |

## Limits

- No independent audit, so the site makes live invoices of $100 at most.
- Mainnet opened to other businesses on 25 December. On 29 December a tester, Ifeanyi studio, [opened one](https://stellar.expert/explorer/public/tx/bd6297b987e60e44d2aa17f8d57b31e8d886ca9b62646e4bc35ccb67ec0b83df) from the Varial app on their phone, by their account, and [made a $1 invoice](https://stellar.expert/explorer/public/tx/a9d999feebd3181864e1f53928f27479efb284d973027b84722414a9c4f47b00). One of their customers, they say, [paid it from Base](https://basescan.org/tx/0x48beed3bbe9a92fd4a442c476429342847fd6604f19c80cc4af98b39a64f644d) and it was [credited on Stellar](https://stellar.expert/explorer/public/tx/1a41788be979e9162763c969adfc7b0d9214f56ca4247235089ee37df7892a73) 22 seconds later. The business then [withdrew its $1](https://stellar.expert/explorer/public/tx/f81f495ead1a01dd159e8b204f5765308e47f92f06990851e30a7ba6c97d55c2) to its own wallet, again on the phone. That is one small payment, not a customer base.
- Fingerprint sign-up was tested with Chrome's virtual authenticator. One tester reports it worked on a phone; we haven't tried a range of phones. A lost passkey that isn't synced can't be recovered.
- A real bank payout needs a licensed partner.
- Amounts are public, as they are for every USDC transfer. What an invoice is for is not.

## License

[Apache-2.0](LICENSE). Landfall is independent of Circle and the Stellar Development Foundation.
