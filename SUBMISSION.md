# Submission: Stellar Hacks, Full Orbit

**Name:** Landfall

**One line:** Send one link, get paid in USDC from another network, and see the right invoice marked paid on Stellar.

**Links**
- Try it, no wallet needed: https://landfall-tau.vercel.app/try
- For judges, three minutes: https://landfall-tau.vercel.app/judge
- Every claim, checked in your browser: https://landfall-tau.vercel.app/verify
- Code: https://github.com/angelraph/landfall
- Video: https://youtu.be/4HFCXebZkVg
- Try to steal from it: https://landfall-tau.vercel.app/challenge

## The problem
If you freelance or run a small shop, clients can now pay you in digital dollars. They pay from different apps and different networks, and the money shows up without a name on it. You get 50 dollars and no idea who sent it. Stellar solves this with a memo, but people forget the memo. Then you match payments by hand, and if someone paid too much you have to ask them for an address and hope they send the right one.

## What it does
In Landfall, every invoice has its own payment address. Your customer sends USDC to that address from Base or Stellar, the same way they send money to anyone. They don't add a memo and they don't connect a wallet to our site. Circle's CCTP carries the money to Stellar, and the invoice marks itself paid.

If the customer sends too much, the contract holds the extra separately. You can't withdraw it. You can only send it back, and it returns to the refund address that came with the payment, on the network it came from.

Two more things came from thinking about what happens around a payment. If a customer says "I've paid" and sends a screenshot, you can paste the payment code and Landfall tells you if it's real, fake, or was sent to someone else. And if a landlord or an embassy asks what you earn, you can send one link to the invoices you choose, and their own browser checks each amount.

## Who it is for
I built it with someone like Ada in mind. She runs a small design studio, her clients use different networks, and she doesn't want to learn about any of them. She types her business name, what the work was and the price, then shares a link. If you run a shop, there is a developer kit that adds the same invoices to your checkout.

## What is new
- **One invoice has an address on each network.** On Stellar it uses the muxed contract addresses that came with Protocol 30 (CAP-84). On Base it is an address calculated from the invoice and the refund address, so it exists before anyone pays.
- **The payment and the bookkeeping happen together.** The invoice number travels inside Circle's message. The same Stellar transaction that creates the USDC also marks the invoice.
- **The refund address arrives with the payment.** Nobody has to ask for it later.
- **AI assistants can pay the same invoices.** One transaction takes an x402 payment and marks the invoice paid.

## How it uses Stellar
There are four kinds of Soroban contract: Landfall itself, a factory that opens a separate one for each business, accounts you open with a fingerprint, and one for agent payments. It also uses the USDC asset contract, Circle CCTP on Stellar, sponsored fees so passkey users don't need XLM, and Stellar's public test anchor (SEP-10 and SEP-24) for a test bank cash-out.

## Proof, on mainnet
| | |
|---|---|
| Landfall contract | `CDQDZ4RISU3XMMEXQGJPZKHQI2WPDEA7IYJQLWDBX2KNF54OWR5K3BBL` |
| Deposit factory on Base | `0xcFAC1b7A0ecc27041D9CFBa572182Bf3D62CBd59` |
| Opens an account for any business | `CCOQJD54LHPMHO6EFRISVINI7L6S6EZXFZOGTW5YPO3463DOUW2MDLPH` |
| Payment sent on Base | `0xc094333a4db4a970a7b0e6e8e969440017c3658cd4e44d16d27b0fd6ed10ab74` |
| Paid on Stellar, 16 seconds later | `4a594e433fca8933a86a8189abfd000c618e5e3a2c3b7b8fa2b1ee6c77e53c79` |
| The extra sent back | `f9e2f243eb048426f43c8fc623a1c65fa1fac2222ef1c8ccf3b69eedb40944a2` |
| Back in the payer's wallet, 11 seconds later | `0xa55cb33d515076350d05f61694dec8e5f45f86af8bceb8dc54d70971fa6bb9a7` |

GitHub rebuilds the contract on every push and fails unless it is byte for byte the one on mainnet. Everything else is in [EVIDENCE.md](EVIDENCE.md).

## How to run it
You need Node 20 or newer. There are no keys to set up. Clone the repo, open the folder and run `npm run demo`. It makes real testnet transactions: a business gets paid from Base, sends back the extra and withdraws.

## What isn't done yet
- Nobody independent has audited it, so the site only makes live invoices up to $100.
- Any business with a Stellar wallet can open a live account since 25 December. That is after the video was recorded, so the video still says it comes next. On 29 December a tester, Ifeanyi studio, [opened one](https://stellar.expert/explorer/public/tx/bd6297b987e60e44d2aa17f8d57b31e8d886ca9b62646e4bc35ccb67ec0b83df) with their own wallet, and told me they used the Varial app on their phone. Their [$1 invoice](https://stellar.expert/explorer/public/tx/a9d999feebd3181864e1f53928f27479efb284d973027b84722414a9c4f47b00) was [paid from Base](https://basescan.org/tx/0x48beed3bbe9a92fd4a442c476429342847fd6604f19c80cc4af98b39a64f644d) and [credited on Stellar](https://stellar.expert/explorer/public/tx/1a41788be979e9162763c969adfc7b0d9214f56ca4247235089ee37df7892a73) 22 seconds later. They told me one of their customers paid it. They have since [withdrawn the $1](https://stellar.expert/explorer/public/tx/f81f495ead1a01dd159e8b204f5765308e47f92f06990851e30a7ba6c97d55c2) to their own wallet, on the phone too. That's one small payment so far.
- Arbitrum payments, fingerprint sign-up, x402 and AI assistants run on testnet. The bank cash-out uses a public test service, not a real bank.
- I tested fingerprint sign-up with Chrome's virtual authenticator, and one tester says it worked on a phone. I haven't tried a range of phones.
