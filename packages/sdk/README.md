# Landfall kit

Invoices for your shop or app that can be paid from Stellar, Base or Arbitrum. Plain JavaScript with types, no build step.

| Import | What it does | Needs |
|---|---|---|
| `@landfall/sdk` | Addresses, links and amounts; asks the hosted service to move a payment along | nothing |
| `@landfall/sdk/stellar` | Open a business, create and read invoices, refund, withdraw, watch for payments | `@stellar/stellar-sdk` |
| `@landfall/sdk/webhooks` | Sign, send and verify notifications | Node |

```js
import { payOptions, privateWords, toUnits } from "@landfall/sdk";
import { createInvoice, createTestOwner, getInvoice, openBusiness, watch } from "@landfall/sdk/stellar";

const owner = await createTestOwner();
const { contract } = await openBusiness(owner);

const words = privateWords({ from: "Your Shop", what: "Order 1042: speckled mug" }); // keep these: the chain stores only their fingerprint
const { id } = await createInvoice(owner, contract, { amount: toUnits("0.25"), words });
console.log((await payOptions(contract, id, { words })).link);

watch(contract, async (event) => {
  const invoice = await getInvoice(contract, Number(event.data.invoice));
  if (invoice.settled) console.log(`Invoice ${invoice.id} is paid`);
});
```

Step by step: [/integrate](https://landfall-tau.vercel.app/integrate). A working shop: [`examples/shop`](../../examples/shop).

`npm test` runs the tests. After changing the code, `npm run types` rebuilds the `.d.ts` files.

Every call takes `{ network: "mainnet" }`; leave it out for testnet. On mainnet the owner needs a little XLM, and amounts should stay modest: the contracts have not been independently audited. Not published to npm.
