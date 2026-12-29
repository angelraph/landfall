# Internal review

This is our own review of Landfall, written while building it. **It is not an independent audit, and none has been done.** It lists the real problems we found in our own work, how each was fixed, and what is still open. The full list of threats is in [THREAT-MODEL.md](THREAT-MODEL.md).

## Scope

| Part | Where | On mainnet |
|---|---|---|
| Invoices, settlement, refunds, withdrawal | `contracts/landfall` | Yes |
| Deposit addresses | `contracts/evm-depot` | Yes, on Base |
| A contract per business | `contracts/landfall-factory` | Yes |
| Accounts owned by a fingerprint or face | `contracts/passkey-account`, `contracts/passkey-factory` | Testnet |
| x402 payments | `contracts/agent-pay`, `apps/web/src/app/api/x402` | Testnet |
| Hosted service, site, relayer, kit, assistants | `apps/web`, `services/relayer`, `packages` | Service, site and kit |

## What we found and fixed

| # | Found | What could have happened | Fix |
|---|---|---|---|
| 1 | Rounding for display dropped the carry: 2.99961 was shown as 2.00 | A wrong amount on screen. The amounts on the chain were right | Whole-number arithmetic that carries ([8905118](https://github.com/angelraph/landfall/commit/8905118)) |
| 2 | Wallet links on mainnet named the testnet USDC issuer | A payer's wallet would have refused, or offered the wrong asset | The issuer comes from the chosen network ([d832e6e](https://github.com/angelraph/landfall/commit/d832e6e)) |
| 3 | The pay page allowed a second payment while the first was being credited | Paying twice by accident | The page waits for the first one ([cc427a3](https://github.com/angelraph/landfall/commit/cc427a3)) |
| 4 | The relayer could lose its place when a node was behind or rate limited | A payment credited late, or missed until someone looked | It keeps its place and re-reads recent history ([073303d](https://github.com/angelraph/landfall/commit/073303d), [542a48c](https://github.com/angelraph/landfall/commit/542a48c)) |
| 5 | Waiting times were counted in blocks, and Base's blocks became ten times faster | The search for payments, the catch-up after a stop and the demo's hourly cap were ten times shorter than intended | Windows are measured in time, and the chain says how many blocks that is ([3e6eeac](https://github.com/angelraph/landfall/commit/3e6eeac)) |
| 6 | An invoice's description could be guessed from its public fingerprint | Someone could test guesses such as "Logo design" | A random 128-bit key is mixed in and stays in the link ([d6a426b](https://github.com/angelraph/landfall/commit/d6a426b)) |
| 7 | A payment stopped halfway if the page was closed | Money waiting at a deposit address until someone returned | A scheduled sweep finishes it, and the demo payment finishes on the server ([837090c](https://github.com/angelraph/landfall/commit/837090c), [1319bee](https://github.com/angelraph/landfall/commit/1319bee)) |
| 8 | Someone could register another person's passkey id first, with their own key | A new user could have opened an account they don't control | The browser compares the account's public key before using it (T17) |
| 9 | A refund address with one wrong character was accepted | A refund sent to an address nobody owns | The address checksum is verified ([dd9e9df](https://github.com/angelraph/landfall/commit/dd9e9df)) |
| 10 | Desk read only the twelve latest invoices | A busy business would not see older ones | It reads up to 200 in one request (25 December) |
| 11 | A receipt could be opened for a look-alike contract | A forged "Paid" receipt that looked like ours | The page checks that Landfall opened the account, and warns if not (25 December) |
| 12 | While testing `/check`, a real payment to another account got a green answer when a test account was selected | A seller trusting a payment that wasn't theirs | A payment on the other network is never a yes. Found before release (25 December) |
| 13 | A crafted proof-of-income link passed the network check | The page would have failed in a confusing way; no amount could be faked | Stricter reading, with a test. Found before release (25 December) |
| 14 | The pay page didn't check that a link's account was opened with Landfall | A payer could have sent real money to a look-alike contract that keeps it | The page asks the factory first, and offers no way to pay if the account isn't ours. Found while preparing to open mainnet to other businesses ([fa50211](https://github.com/angelraph/landfall/commit/fa50211)) |
| 15 | Real-money pages read from one public Stellar node, and Desk read a week of events again every 20 seconds | Balances and invoices would not load when that node was busy. No money at risk | A second node answers when the first doesn't, and Desk reads only new events (25 December) |
| 16 | The site gave a wallet extension two seconds to answer, the limit in the wallet's own library | People with Varial installed were told they had no wallet. Waking it took 8.7 seconds in our test. No money at risk | The site asks for up to 20 seconds, starts when the page opens, and says what to check. Tested with the real extension (27 December) |
| 17 | The link that opens Varial on a phone lacked part of the app's registered address | Varial opened and nothing connected, so nobody could use it from a phone. Our test missed it because it read the code directly. No money at risk | The link now uses the registered address, the page reconnects when the person comes back, and a wrong network is explained. The test now applies Varial's own link rule (29 December) |
| 18 | After a minute or more in a phone wallet, the page reported a failure although the wallet had signed | People signed and nothing happened. No money at risk: an unsent signature does nothing | The page waits for the wallet's own answer and opens a fresh connection when the person returns. Tested with the connection cut for 66 seconds (29 December) |

None of these let anyone withdraw money from the contract.

## How it is checked

| Check | Result |
|---|---|
| Soroban contracts | 47 tests, and no Clippy warnings |
| Main contract | A 200-step random sequence over every entry point, checking the balances after each step |
| Deposit contracts | 31 Foundry tests, including fuzzing and pinned message bytes |
| Relayer, kit, assistants, site | 7, 7, 4 and 9 tests |
| Source and mainnet | GitHub rebuilds the contract on every push and compares it byte for byte |
| Live contract | [Seven attacks](https://landfall-tau.vercel.app/challenge), answered by a public Stellar node |
| Live endpoint | `packages/mcp/attack.mjs` tries to misuse the x402 endpoint |

## What is still open

| | Why it matters | What we do about it |
|---|---|---|
| No independent audit | We can miss our own mistakes | The site makes live invoices of $100 at most, and says why |
| The operator decides which invoice a plain Stellar transfer belongs to | A leaked key could credit the wrong invoice or misdirect extra money | It can't withdraw, and the owner can remove it at any time |
| Passkeys were tested with Chrome's virtual authenticator, and by one person on a phone | A real phone may behave differently | Testnet only until it has been tried on more phones |
| A passkey that isn't synced can't be recovered | The account would be lost with the device | The site says so before sign-up |
| Circle is trusted for USDC and CCTP | If it stops, payments between networks stop | Payments inside Stellar keep working |
