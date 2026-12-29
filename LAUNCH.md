# From here to real customers

What already runs live, what is missing before we would call it ready for everyone, and in what order we would do it.

## Today

- On mainnet, three invoices of the project's own account have been paid with real USDC, and extra money has gone back to Base twice. The proof is in [EVIDENCE.md](EVIDENCE.md).
- Since 25 December any business with a Stellar wallet can open its own mainnet account from [Desk](https://landfall-tau.vercel.app/desk?net=mainnet). It costs about 0.14 XLM, paid to the network. This is early access: the site makes live invoices from $1 to $100, and it is still very new. On 29 December a tester, Ifeanyi studio, opened the first account that isn't ours and made a $1 invoice, which one of their customers, by their account, paid from Base the same morning. They have withdrawn the money to their own wallet, all from their phone.
- On testnet, anyone can open a business, with no wallet, at [/try](https://landfall-tau.vercel.app/try).
- Settlement is hosted. Nobody's computer has to be on.

## Before we raise the limit

| Step | Why |
|---|---|
| Independent audit of `landfall`, `landfall-factory` and `evm-depot` | Other people's money needs other people's eyes |
| Try fingerprint sign-up on real iPhones and Android phones, then put it on mainnet | So far it was tested with a virtual device, and one tester reports it worked on a phone. Until then a live account needs a Stellar wallet |
| A way back into an account when a phone is lost | A second passkey, added while the first still works |
| Move the operator key into managed signing | It can't withdraw, but it should not sit in a settings page for long |
| Alerts when fee money runs low | Payments would wait, not be lost, but nobody should have to notice by hand |

## First users

Freelancers and small studios who are already paid in USDC, by clients who hold it on Base. They have the problem every week, and they can start with one link. Shops come next, through the [developer kit](packages/sdk/).

## How it could pay for itself

Landfall charges nothing today. Settling a payment costs us between 0.03 and 0.06 XLM in fees. A small fee per paid invoice would cover that. It would be shown on the invoice, and it would need a new contract version, because today's contract has no fee in it at all.

## Bank payouts

Desk already speaks SEP-10 and SEP-24, the standards Stellar's cash-out partners use, and has been run against Stellar's public test partner. A real payout needs an agreement with a licensed partner in each country.
