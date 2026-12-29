# For judges: check Landfall in three minutes

**Landfall lets a business get paid in dollars from any network, know which invoice each payment is for, and send back what's extra.** Every invoice has its own address, so there is no memo to forget. It is a set of Soroban contracts on Stellar, Circle CCTP, and an app that needs no wallet to try.

Site: https://landfall-tau.vercel.app · Video: https://youtu.be/4HFCXebZkVg

## 1. Use it (about a minute, no wallet)

1. Open [/try](https://landfall-tau.vercel.app/try). Type a business name and what the invoice is for, then press **Create my invoice**. This opens a real contract on Stellar's testnet.
2. Press **Pay as a customer**. Test USDC is sent on Base Sepolia as a plain transfer. The invoice usually turns **Paid** on Stellar in 15 to 30 seconds.
3. Press **Send back the extra**. It returns to the address that paid, on Base.

Every step on the page links to its transaction.

Then try to break it, again with no wallet:

- [/challenge](https://landfall-tau.vercel.app/challenge) runs seven attacks against the live mainnet contract, including with our own service's key. A public Stellar node answers. Nothing is submitted.
- [/check](https://landfall-tau.vercel.app/check) tells a real payment from a counterfeit token we sent to one of our own test invoices, and from one that went to someone else.
- [/statement](https://landfall-tau.vercel.app/statement) turns paid invoices into a proof of income that the reader's own browser checks.

## 2. Check that it happened with real USDC

On 24 December, on mainnet:

| What | Transaction |
|---|---|
| A payer sends 1.10 USDC on Base, by plain transfer, for a 1.00 invoice | [Base `0xd5e062ff…`](https://basescan.org/tx/0xd5e062ffeedbab17aa236e5532cd28db05cc3793f7686d84c538ea332043e9ab) |
| Stellar records invoice 1 as paid, 25 seconds later | [Stellar `46c478a5…`](https://stellar.expert/explorer/public/tx/46c478a591307ab2c427104c8be450dfbc27c40347781f0f3d5ffd4ee061019d) |
| The business returns the extra 0.099857 | [Stellar `4cf9a05e…`](https://stellar.expert/explorer/public/tx/4cf9a05e493ee8e9173c4dd376cddea7cbf7fc55709161592e4377058eda8ebd) |
| It arrives back on Base | [Base `0x099b1bb7…`](https://basescan.org/tx/0x099b1bb78462b2395055703b936f522f809653163fba7e65dd089c229742cbef) |
| Another invoice is paid by a plain Stellar transfer to its own address, no memo | [Stellar `9bc6d311…`](https://stellar.expert/explorer/public/tx/9bc6d311dd5f5362dd2313a9c7de74ebb121a86bb48ee8b23539643a0baaf932) |
| A third invoice, settled by the hosted service with our own relayer switched off: paid 16 seconds after the money was sent | [Stellar `4a594e43…`](https://stellar.expert/explorer/public/tx/4a594e433fca8933a86a8189abfd000c618e5e3a2c3b7b8fa2b1ee6c77e53c79) |

**The code here is the code there.** [GitHub rebuilds the contract](https://github.com/angelraph/landfall/actions/workflows/ci.yml) on every push and fails unless it is byte for byte what runs on mainnet (job "Source matches the mainnet contract").

[/verify](https://landfall-tau.vercel.app/verify) checks every claim again from your own browser. [EVIDENCE.md](EVIDENCE.md) has all of them.

## 3. Run it yourself

Node 20 or newer. No keys, no `.env`:

```bash
git clone https://github.com/angelraph/landfall && cd landfall
npm run demo          # the whole journey, Base to Stellar and back, with links
npm run demo:agents   # two assistants invoice and pay each other with x402
npm run shop          # an example shop at http://localhost:4100
```

The first run installs packages, which can take a few minutes. After that the first demo takes about a minute. To run the tests, see [README](README.md#run-the-tests).

## What is new here

- **One invoice, one address on every network.** On Stellar it is a muxed contract address (CAP-84, Protocol 30). On Base and Arbitrum it is a CREATE2 address computed from the invoice. Nobody has to connect a wallet or type a memo.
- **Settling is reconciling.** Landfall is both the receiver and the only allowed caller of Circle's message, and the invoice number is inside it. One transaction mints the money and marks the invoice. See [`settle_cctp`](contracts/landfall/src/lib.rs).
- **Refunds cross networks too.** The way back arrives with the payment. The business can't withdraw extra money, only return it.
- **Software can pay the same invoice.** [`agent-pay`](contracts/agent-pay/src/lib.rs) turns a standard x402 payment into a paid invoice in one transaction.

## Which parts run where

| | Mainnet | Testnet |
|---|---|---|
| Invoices, W addresses, payment from Base, refund to Base | Yes | Yes |
| Payment from Arbitrum | No | Yes |
| Any business can open its own account | Yes, with a Stellar wallet. Early access: invoices from $1 to $100 | Yes, with a passkey or no wallet at all |
| `/try` and passkey sign-up | No | Yes |
| Settling with nobody's computer on | Yes: hosted since 24 December | Yes: hosted, plus a sweep for closed pages |
| Assistants and x402 | No | Yes |
| Bank cash-out | No | Stellar's public **test** anchor. No real bank |

## What isn't done

- No independent audit, so the site keeps live invoices to $100. The contract itself has no such limit.
- Mainnet opened to other businesses on 25 December. On 29 December a tester, Ifeanyi studio, [opened one](https://stellar.expert/explorer/public/tx/bd6297b987e60e44d2aa17f8d57b31e8d886ca9b62646e4bc35ccb67ec0b83df) from the Varial app on their phone, by their account, and [made a $1 invoice](https://stellar.expert/explorer/public/tx/a9d999feebd3181864e1f53928f27479efb284d973027b84722414a9c4f47b00). One of their customers, they say, [paid it from Base](https://basescan.org/tx/0x48beed3bbe9a92fd4a442c476429342847fd6604f19c80cc4af98b39a64f644d) and it was [credited on Stellar](https://stellar.expert/explorer/public/tx/1a41788be979e9162763c969adfc7b0d9214f56ca4247235089ee37df7892a73) 22 seconds later. The business then [withdrew its $1](https://stellar.expert/explorer/public/tx/f81f495ead1a01dd159e8b204f5765308e47f92f06990851e30a7ba6c97d55c2) to its own wallet, again on the phone. That is one small payment, not a customer base.
- A real bank payout needs a licensed anchor and an agreement with it.
- Passkey sign-up was tested with Chrome's virtual authenticator. One tester reports it worked on a phone; we haven't tried a range of phones. A lost passkey that isn't synced can't be recovered.
- Crediting a plain Stellar transfer relies on the operator, which can't withdraw. [What it can and can't do](THREAT-MODEL.md).
- Amounts are public, as they are for every USDC transfer. What an invoice is for is not: the chain keeps only a keyed fingerprint.
