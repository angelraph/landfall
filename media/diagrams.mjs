/**
 * Draws the README's two diagrams as pictures, so they look the same everywhere.
 *   npm i --no-save playwright-core mermaid && node media/diagrams.mjs
 * CHROME can point at another Chrome or Chromium.
 */
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const DIAGRAMS = {
  payment: `sequenceDiagram
    participant C as Customer
    participant D as Deposit address on Base
    participant S as Hosted service
    participant X as Circle CCTP
    participant L as Landfall on Stellar
    C->>D: Send USDC, a plain transfer
    S->>D: Move it on
    D->>X: Burn, with the invoice number and refund address inside
    S->>L: settle_cctp
    L->>X: Receive the message and mint USDC
    L->>L: Mark the invoice, set the extra aside
    Note over X,L: The last two steps are one Stellar transaction`,
  architecture: `flowchart LR
    subgraph People
      B[Business: Desk]
      P[Customer: pay page]
      A[AI assistant or shop]
    end
    subgraph Site[apps/web]
      W[Static pages that read the chain]
      H[Hosted service]
    end
    subgraph EVM[Base and Arbitrum]
      F[Deposit factory and addresses]
    end
    subgraph Stellar
      L[Landfall contract]
      K[Factory, passkey accounts, agent-pay]
    end
    B --> W
    P --> W
    A --> K
    W --> L
    P -- USDC --> F
    H --> F
    F -- Circle CCTP --> L
    H --> L
    K --> L`,
};

const entry = createRequire(import.meta.url).resolve("mermaid");
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });
await page.setContent(`<body style="margin:0;background:#fff"><div id="box" style="display:inline-block;padding:28px;background:#fff"></div></body>`);
await page.addScriptTag({ path: join(dirname(entry), "mermaid.min.js") });
for (const [name, code] of Object.entries(DIAGRAMS)) {
  await page.evaluate(async ([id, text]) => {
    const m = window.mermaid;
    m.initialize({
      startOnLoad: false,
      theme: "base",
      themeVariables: { fontFamily: "Inter, Segoe UI, sans-serif", fontSize: "16px", primaryColor: "#E8F0FE", primaryTextColor: "#0A1F44", primaryBorderColor: "#0B3D91", lineColor: "#0B3D91", clusterBkg: "#F5F7FB", clusterBorder: "#D5DCE8", noteBkgColor: "#E6F9F5", noteBorderColor: "#12D6B0", noteTextColor: "#0A1F44" },
      flowchart: { useMaxWidth: false },
      sequence: { useMaxWidth: false, mirrorActors: false },
    });
    document.querySelector("#box").innerHTML = (await m.render(`d-${id}`, text)).svg;
  }, [name, code]);
  await page.locator("#box").screenshot({ path: fileURLToPath(new URL(`./${name}.png`, import.meta.url)) });
  console.log(name);
}
await browser.close();
