# Submission: Stellar Hacks, Full Orbit

**Name:** Landfall

**One line:** Get paid in dollars from other networks, know which invoice each payment is for, and send back what's extra. Settled on Stellar.

**Links**
- Try it, no wallet needed: https://landfall-tau.vercel.app/try
- For judges, three minutes: https://landfall-tau.vercel.app/judge
- Every claim, checked in your browser: https://landfall-tau.vercel.app/verify
- Code: https://github.com/angelraph/landfall
- Video: see the README

## The problem
Freelancers, studios and small shops are now paid in digital dollars, from many apps and on many networks. The money arrives without a name. If the payer forgets the memo, someone has to match it by hand, and returning an overpayment means asking for an address and hoping it's the right one.

## What it does
Every invoice gets its own address on each network. A customer sends USDC to it from Base or Stellar, by a plain transfer, with no memo and no wallet to connect (Arbitrum works on testnet). The money crosses through Circle CCTP and the invoice marks itself paid on Stellar. Extra money is kept apart: the business can't withdraw it, only send it back, across networks, to the address that paid.

## Who it is for
Someone like Ada, who runs a small design studio, has clients on different networks and doesn't want to learn any of them. She types a name, a description and an amount, and shares a link. Developers can add the same invoices to a shop with the kit.

## What is new
- **The address is the invoice, on every network.** On Stellar it is a muxed contract address (CAP-84, Protocol 30). Elsewhere it is a CREATE2 address computed from the invoice and the way back.
- **Settling is reconciling.** Landfall is the receiver and the only allowed caller of Circle's message, and the invoice number is inside it. One transaction mints the money and marks the invoice.
- **The refund's way back arrives with the payment**, so nobody has to ask for an address.
- **Software can pay the same invoice.** One contract turns an x402 payment into a paid invoice in one transaction.

## How Stellar is used
Soroban contracts (Landfall, a factory that opens one per business, passkey accounts, agent payments), muxed contract addresses, the USDC Stellar Asset Contract, Circle CCTP on Stellar, fee sponsorship for passkey owners, and SEP-10 and SEP-24 with Stellar's public test anchor.

## Proof, on mainnet
| | |
|---|---|
| Landfall contract | `CDQDZ4RISU3XMMEXQGJPZKHQI2WPDEA7IYJQLWDBX2KNF54OWR5K3BBL` |
| Deposit factory on Base | `0xcFAC1b7A0ecc27041D9CFBa572182Bf3D62CBd59` |
| Payment sent on Base | `0xc094333a4db4a970a7b0e6e8e969440017c3658cd4e44d16d27b0fd6ed10ab74` |
| Paid on Stellar, 16 seconds later | `4a594e433fca8933a86a8189abfd000c618e5e3a2c3b7b8fa2b1ee6c77e53c79` |
| The extra sent back | `f9e2f243eb048426f43c8fc623a1c65fa1fac2222ef1c8ccf3b69eedb40944a2` |
| Back in the payer's wallet, 11 seconds later | `0xa55cb33d515076350d05f61694dec8e5f45f86af8bceb8dc54d70971fa6bb9a7` |

GitHub rebuilds the contract on every push and fails unless it is byte for byte the one on mainnet. Everything else is in [EVIDENCE.md](EVIDENCE.md).

## Run it
```bash
git clone https://github.com/angelraph/landfall && cd landfall
npm run demo          # Base to Stellar and back, on testnet. No keys needed
```

## What isn't done
- No independent audit. Amounts on mainnet are deliberately small.
- On mainnet, Landfall serves the project's own contract. Any business can open an account on testnet.
- Payment from Arbitrum, passkey sign-up, x402 and assistants are on testnet. The bank cash-out uses a public test anchor, not a bank.
- Passkey sign-up was tested with Chrome's virtual authenticator, not yet on a physical phone.
