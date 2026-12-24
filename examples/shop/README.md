# Kiln & Clay: an example shop

```bash
cd examples/shop
npm install
npm start        # http://localhost:4100
```

Node 20 or newer. No keys, no wallet: the first start makes a test account and opens the shop's own Landfall business on
Stellar's testnet. Press **Buy**, then **Pay as the demo customer**. The order is usually paid in under half a minute.

- [`shop.js`](shop.js): checkout, the signed notification, and the on-chain check before an order counts as paid.
- [`pages.js`](pages.js): the two pages.

Its test key and orders are in `.shop.json`, which git ignores. Delete that file to start over.
