# Landfall web

Next.js (App Router, Cache Components) site for Landfall. Every page is prerendered static and prefetched. Live figures are read in the browser from Stellar Horizon (ledger stream) and Soroban RPC (contract state and events). There is no backend and no database.

```bash
npm install
npm run dev     # http://localhost:3000
npm run build
```

Network config and every contract address: `src/lib/config.ts`.
