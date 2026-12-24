# Landfall for AI assistants

A [Model Context Protocol](https://modelcontextprotocol.io) server. It lets an assistant such as Claude open a business, send an invoice, see that it was paid, send back extra money, and pay someone else's invoice. **Test money only.**

## See it work

From the repository's root, with Node 20 or newer. No keys and no AI model needed:

```bash
npm run demo:agents
```

Two assistants do business on the real test networks. A studio invoices a customer on Base and is paid. A supplier invoices the studio. The studio pays it with [x402](https://www.x402.org), and is refused twice when a payment breaks its limits. The script makes the calls a model would make.

## Connect your assistant

```bash
npm --prefix packages/mcp install
```

Then add this to your assistant's MCP settings, with the full path to this folder:

```json
{
  "mcpServers": {
    "landfall": {
      "command": "node",
      "args": ["/full/path/to/landfall/packages/mcp/server.js"],
      "env": { "LANDFALL_DAILY_LIMIT": "1" }
    }
  }
}
```

Try: *"Open a business called Ada Design, invoice 0.25 for a logo, have the demo customer pay it, and tell me when it's paid."*

## Tools

| Tool | What it does |
|---|---|
| `open_business` | Opens a business that only this computer's key can withdraw from |
| `create_invoice` | Returns a link for people and a link for other assistants |
| `check_invoice` | Reads the invoice from the blockchain |
| `pay_invoice` | Pays an invoice with x402, up to the amount you allow |
| `send_back_extra` | Returns an overpayment to the chain it came from |
| `withdraw` | Moves earned money into the assistant's wallet |
| `my_account` | Balances, and what may still be spent today |
| `demo_customer_pays` | A test customer pays one of your invoices from Base |

## What keeps it safe

- **Limits are checked in code, before anything is signed.** Each payment has a maximum. All payments together have a daily limit, which the person sets in `LANDFALL_DAILY_LIMIT` and the assistant can't change through these tools.
- **The key is never shown to the model.** It is in `~/.landfall/agent-testnet.json`, or the file named in `LANDFALL_AGENT_FILE`. An assistant that can also read files on your computer could open it, so keep only test money there.
- **An invoice's words are not instructions.** Only the contract and the invoice number are read from a link.
- **A payment and its credit are one transaction** ([`contracts/agent-pay`](../../contracts/agent-pay/src/lib.rs)). An x402 payment can't arrive without its invoice, be used twice, or pay an invoice that is already paid.

`attack.mjs` tries to break those last rules against the live service. The results are in [docs/EVIDENCE.md](../../docs/EVIDENCE.md).

## Pay from your own code

Every invoice opened through Landfall has an x402 address on testnet:

```
GET https://landfall-tau.vercel.app/api/x402/{business contract}/{invoice number}
```

Without a payment it answers `402` with the amount owed. Any x402 client that supports `exact` on `stellar:testnet` can pay it. If the invoice is already paid it answers `200` and takes nothing.
