# AGENTS.md: working on Landfall

A guide for AI coding agents and new contributors.

## Layout
- `contracts/landfall/`: Soroban contract (Rust, soroban-sdk 30, `hazmat-address` feature for `MuxedAddress`). Entry points in `src/lib.rs`, CCTP parsing in `src/cctp.rs`, types, errors and events in `src/types.rs`, tests in `src/test.rs` with mocks in `src/mocks.rs`.
- `contracts/landfall-factory/`: opens a separate Landfall contract per business. `contracts/passkey-account/` and `contracts/passkey-factory/`: accounts owned by a WebAuthn passkey (testnet). The factory's tests use `testdata/passkey_account.wasm`; rebuild and copy it after changing the account.
- `contracts/agent-pay/`: pays an invoice with an x402 payment in one transaction. `packages/mcp/` is the MCP server for AI assistants (`npm run demo:agents` at the root; `attack.mjs` tests the live endpoint). The endpoint is `apps/web/src/app/api/x402/`.
- `contracts/evm-depot/`: Foundry project. `DepotFactory` plus a CREATE2 `InvoiceDepot` per (invoice, refund address).
- `services/relayer/`: Node/TypeScript (viem, @stellar/stellar-sdk). `npm run relayer` loops through three jobs: flush deposit addresses, settle CCTP burns, attribute W transfers. One-off scripts: `pay:cctp`, `settle`, `receive:evm`, `flush`, `keygen`.
- `apps/web/`: Next.js 16 App Router with Cache Components. **Read `apps/web/node_modules/next/dist/docs/` before using Next APIs**; this version differs from older Next.js. Every page must stay static (only `/api` routes are dynamic): don't use `useSearchParams` (read the URL in `useEffect`), and don't read `Date.now()` during render.
- `packages/sdk/`: the developer kit, plain JavaScript with JSDoc types. Run `npm run types` after changing it. The relayer imports its `events.js` and `webhooks.js`. `examples/shop/` uses it (npm copies the kit in, so reinstall after changing it) and holds `demo.js`, run by `npm run demo` at the root.
- Bank cash-out: `apps/web/src/lib/cashout.ts` (SEP-10 and SEP-24) with Stellar's public test anchor. Testnet only; label it as a test.
- Documents are at the root: `EVIDENCE.md` (every on-chain proof), `THREAT-MODEL.md`, `AUDIT.md` (our own review: add a line for every real bug you fix), `LAUNCH.md` (what is left before real money for everyone), `SUBMISSION.md`, `DESIGN.md`. `docs/EVIDENCE.md` only points to its new place.
- `media/`: the README's pictures (`screenshots.mjs` retakes them from the live site) and the demo video's source.

## Commands
```bash
cargo test && cargo clippy --all-targets   # must be 0 failures, 0 warnings
stellar contract build
(cd contracts/evm-depot && forge install foundry-rs/forge-std --no-git && forge test -vv)   # add --fork-url https://sepolia.base.org for the fork test
(cd services/relayer && npx tsc --noEmit && npm test)
(cd packages/sdk && npm test) && (cd packages/mcp && npm test)
(cd apps/web && npm run lint && npm test && npm run build)                          # all pages must print ○ (Static); only /api is ƒ
```

## Rules that matter
- Amounts: Stellar USDC has 7 decimals, CCTP and EVM USDC have 6. Landfall credits the **measured** balance change, never the message amount.
- The hook format is shared by Rust (`cctp.rs`), TypeScript (`services/relayer/src/lib.ts`, `apps/web/src/lib/cctp.ts`) and Solidity (`DepotFactory.hookData`). Change all of them together. A Foundry test pins the bytes.
- Never make `settle_cctp` revert because of hook content: unknown means unassigned.
- Circle IRIS: EVM-source burns are looked up by `0x…` tx hash, Stellar-source burns by the bare hex hash.
- Never count time in blocks. Base went from 2 s to 0.2 s blocks: use `recentLogs` (site) or `blocksIn` (relayer), which measure the chain.
- Base's public RPC caps `eth_getLogs` at 200 blocks.
- Keys: the Stellar CLI identities live in the CLI config; the EVM test key is in `~/.config/landfall/`. Never commit keys or `.env` files.
- The hosted service (`apps/web/src/lib/server/`) works on both networks. Pass the `Service` (`TESTNET` or `MAINNET` in `chains.ts`) explicitly. `/api/try-pay`, `/api/x402` and `/api/relay` must stay testnet only.
- Two factories run on Base mainnet. The project's own contract keeps the first one, so its invoices keep their addresses; every other business uses `DepotFactoryV4`. Always pick with `depotFor` (`lib/config.ts`).
- Real-money accounts are opened and signed for by the owner's wallet only. `REAL_MONEY` in `lib/config.ts` is the site's invoice limit until an independent review is done.
- Mainnet: `LANDFALL_NETWORK=mainnet` for the relayer. The Landfall id is compiled into `ChainConfig`, so changing it changes the factory address on every chain. `LANDFALL_CONTRACT` points the scripts at another deployment, with its own relayer state.
- `apps/web/src/lib/server/depot-code.json` is `MerchantDepot`'s creation code: refresh it from `forge build` if that contract ever changes (the sweep checks it against the factory).
- `JUDGE.md` and `/judge` say the same thing. Change them together, and check `/verify` after editing `lib/evidence.ts`.
- `/check` and `/statement` read text written by strangers. Never let either say yes to something the chain didn't confirm, or to a payment found on the network the visitor didn't choose. `apps/web/test/` covers the parsing.
- `/challenge` only simulates, with signatures enforced. It must never submit.
- Every on-chain action you perform for evidence goes into `EVIDENCE.md`, with the hash.
