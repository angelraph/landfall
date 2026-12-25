import type { Metadata } from "next";
import type { ReactNode } from "react";
import { CodeBlock } from "@/components/code-block";
import { ArrowRight, ButtonLink, Container, PageHero } from "@/components/ui";
import { NETWORKS, REPO_URL } from "@/lib/config";

export const metadata: Metadata = {
  title: "Integrate",
  description: "Add invoices that can be paid from Base or Stellar to your shop or app: a small kit, signed notifications and a working example shop.",
};

const t = NETWORKS.testnet;

const SHOP = `git clone ${REPO_URL}
cd landfall/examples/shop
npm install
npm start          # http://localhost:4100`;

const INSTALL = `# in your app's folder, next to the landfall folder you cloned
npm install --install-links ../landfall/packages/sdk @stellar/stellar-sdk`;

const OPEN = `import { createTestOwner, openBusiness } from "@landfall/sdk/stellar";

const owner = await createTestOwner();        // a funded test account; keep owner.secret() on your server
const { contract } = await openBusiness(owner);`;

const INVOICE = `import { amountToSend, payOptions, privateWords, toUnits } from "@landfall/sdk";
import { createInvoice } from "@landfall/sdk/stellar";

const amount = toUnits("25.00");
const words = privateWords({ from: "Your Shop", what: "Order 1042: speckled mug" });
const { id } = await createInvoice(owner, contract, { amount, words });

const pay = await payOptions(contract, id, { words });
pay.link                    // a page where anyone can pay it
pay.stellar.address         // on Stellar: send 25 USDC here, no memo
pay.deposit[0].address      // on Base or Arbitrum: send USDC here,
amountToSend(amount)        // "25.01", which covers the transfer fee`;

const NOTIFY = `import { settle } from "@landfall/sdk";
import { watch } from "@landfall/sdk/stellar";
import { deliver } from "@landfall/sdk/webhooks";

// Every payment and refund on your contract, in order, as a signed POST to your server.
watch(contract, (event) => deliver("https://your-shop.example/landfall", SECRET, event), {
  cursor: await loadCursor(),      // carry on after a restart
  onCursor: saveCursor,
});

// Optional, while a customer waits on your order page: move their payment along now.
await settle(contract, id);`;

const RECEIVE = `import { toUnits } from "@landfall/sdk";
import { getInvoice } from "@landfall/sdk/stellar";
import { verifyWebhook } from "@landfall/sdk/webhooks";

// rawBody must be the exact text you received, before JSON.parse
if (!verifyWebhook(rawBody, headers["landfall-signature"], SECRET)) return 401;
const event = JSON.parse(rawBody);
if (await alreadyHandled(event.id)) return 200;

// The chain has the last word.
const invoice = await getInvoice(contract, Number(event.data.invoice));
if (invoice.settled && invoice.amount === toUnits(order.price)) await ship(order);`;

const EVENT = `POST /landfall
Landfall-Event-Id: 0027563468018311168-0000000007      the same on every retry
Landfall-Signature: t=1798104783,v1=<hex HMAC-SHA256>

{
  "id": "0027563468018311168-0000000007",
  "type": "invoice.overpaid",
  "created": "2026-12-24T11:33:41Z",
  "data": {
    "network": "testnet",
    "contract": "CCMX3THL…",
    "invoice": "1",
    "amount": "2999610",
    "tx": "755e3a7a…",
    "applied": "2500000",
    "surplus": "499610",
    "via": "cctp"
  }
}`;

const SELF = `stellar contract build
stellar contract deploy --network testnet --source <your-key> \\
  --wasm target/wasm32v1-none/release/landfall.wasm \\
  -- \\
  --owner <your G address> \\
  --token ${t.usdc} \\
  --transmitter ${t.cctp.messageTransmitter} \\
  --token_messenger ${t.cctp.tokenMessengerMinter} \\
  --local_domain 27

cd services/relayer && npm install
export LANDFALL_CONTRACT=<your contract>
export LANDFALL_OPERATOR=<stellar CLI key name>
export LANDFALL_OPERATOR_ADDRESS=<its G address>
export LANDFALL_SUBMITTER=<stellar CLI key name>
export WEBHOOK_URL=https://your-shop.example/landfall
export WEBHOOK_SECRET=<a long random string>
npm run relayer`;

const STEPS = [
  ["shop", "See it working first"],
  ["open", "Open your business"],
  ["invoice", "Create an invoice"],
  ["notifications", "Know when you're paid"],
  ["check", "Check, then ship"],
  ["assistants", "Let assistants pay"],
  ["own", "Run everything yourself"],
  ["before-you-ship", "Before you ship"],
];

const mono = "break-words font-mono text-[13px] text-ink";
const link = "text-navy-700 underline";

function Step({ n, children }: { n: number; children: ReactNode }) {
  const [id, title] = STEPS[n - 1];
  return (
    <section id={id} className="scroll-mt-24">
      <p className="font-mono text-[12px] text-navy-700">Step {n}</p>
      <h2 className="headline mt-1 text-[28px] text-ink">{title}</h2>
      <div className="mt-4 space-y-4 text-[15px] leading-relaxed text-slate">{children}</div>
    </section>
  );
}

export default function IntegratePage() {
  return (
    <>
      <PageHero eyebrow="Integrate" strong="Take payment from another network" muted="with a few lines in your shop or app.">
        <div className="flex flex-wrap gap-3">
          <ButtonLink href={`${REPO_URL}/tree/main/examples/shop`}>
            Example shop <ArrowRight />
          </ButtonLink>
          <ButtonLink href={`${REPO_URL}/tree/main/packages/sdk`} variant="secondary">
            Kit source
          </ButtonLink>
        </div>
      </PageHero>

      <Container className="mt-14 grid gap-12 lg:grid-cols-[240px_1fr]">
        <nav className="hidden h-fit space-y-1 text-[14px] lg:sticky lg:top-24 lg:block" aria-label="On this page">
          {STEPS.map(([id, l], i) => (
            <a key={id} href={`#${id}`} className="flex gap-3 rounded-lg px-3 py-1.5 text-slate hover:bg-mist hover:text-ink">
              <span className="font-mono text-[12px] leading-[21px] text-slate-light">{i + 1}</span>
              {l}
            </a>
          ))}
        </nav>

        <div className="min-w-0 max-w-3xl space-y-16">
          <Step n={1}>
            <p>
              Kiln &amp; Clay is a small shop built with the kit. It opens its own business on Stellar&apos;s testnet the first time it
              starts, so you need no keys and no wallet. Buy a mug, press “Pay as the demo customer”, and watch the order turn paid.
            </p>
            <CodeBlock title="Terminal">{SHOP}</CodeBlock>
          </Step>

          <Step n={2}>
            <p>
              Each business gets its own Landfall contract, so nobody else holds your money and only you can withdraw it. The kit is not on
              npm yet; install it from the repository.
            </p>
            <CodeBlock title="Terminal">{INSTALL}</CodeBlock>
            <CodeBlock title="open.js, once">{OPEN}</CodeBlock>
            <p className="text-[14px]">
              Opening a business also lets Landfall&apos;s hosted service credit payments and return extra money for you. It can never
              withdraw, and you can remove it whenever you like.
            </p>
          </Step>

          <Step n={3}>
            <p>
              Show the customer the link, or put the addresses on your own page. Whichever way they pay, the money lands on that invoice. The
              words stay in the link. The chain stores only a fingerprint, made with a random key so nobody can guess them.
            </p>
            <CodeBlock title="checkout.js">{INVOICE}</CodeBlock>
          </Step>

          <Step n={4}>
            <p>
              <code className={mono}>watch</code> reads your contract&apos;s own events, so nothing is missed: a transfer from Base, a Stellar
              wallet, or a refund you started on Desk. An event your server doesn&apos;t accept is sent again until it does.
            </p>
            <CodeBlock title="notify.js">{NOTIFY}</CodeBlock>
            <p>
              There are four types: <code className={mono}>invoice.paid</code>, <code className={mono}>invoice.partial</code>,{" "}
              <code className={mono}>invoice.overpaid</code> and <code className={mono}>invoice.refunded</code>.
            </p>
            <CodeBlock title="What you receive">{EVENT}</CodeBlock>
          </Step>

          <Step n={5}>
            <p>Check the signature, ignore repeats, then read the invoice from Stellar yourself before you hand anything over.</p>
            <CodeBlock title="webhook.js">{RECEIVE}</CodeBlock>
          </Step>

          <Step n={6}>
            <p>
              Every testnet invoice also has an address for software. Any <a className={link} href="https://www.x402.org">x402</a> client
              that supports Stellar can pay it, and the transfer and the invoice&apos;s credit are one transaction.
            </p>
            <CodeBlock title="Any x402 client">{`GET https://landfall-tau.vercel.app/api/x402/{business contract}/{invoice number}
→ 402, with what is owed     → 200 and a receipt, once it is paid`}</CodeBlock>
            <p>
              To give an AI assistant its own invoices and a spending limit, connect our{" "}
              <a className={link} href={`${REPO_URL}/tree/main/packages/mcp`}>
                MCP server
              </a>
              . It works with Claude and other assistants that support MCP. See two of them do business first:
            </p>
            <CodeBlock title="Terminal, in the repository">npm run demo:agents</CodeBlock>
          </Step>

          <Step n={7}>
            <p>
              You don&apos;t have to rely on our hosted service. Deploy the contract yourself and run the open-source relayer: it settles
              payments from other chains, credits direct Stellar payments and sends the same signed notifications. You need Rust and Stellar
              CLI 30. Call <code className={mono}>set_operator</code> as the owner first, so it can act for you.
            </p>
            <CodeBlock title="Terminal, in the repository">{SELF}</CodeBlock>
            <p className="text-[14px]">
              To pay from an EVM contract instead of a plain transfer, use the{" "}
              <a className={link} href="/developers#hook">
                Landfall hook
              </a>
              . Every function is in the{" "}
              <a className={link} href="/developers">
                contract reference
              </a>
              .
            </p>
          </Step>

          <Step n={8}>
            <ul className="space-y-3">
              {[
                'Every call uses testnet unless you pass { network: "mainnet" }. On mainnet the owner pays the network fees in XLM, about 0.14 to open an account.',
                "Keep the owner's key on your server. Anyone who has it can withdraw.",
                "Amounts have 7 decimals on Stellar and 6 on other chains. toUnits and fromUnits convert and never round.",
                "Stellar's public servers keep about seven days of events. If your watcher is off for longer, read your open invoices again with getInvoice.",
                "The contracts have not been independently audited, so keep mainnet amounts modest. Our own site stops at $100 an invoice.",
              ].map((x) => (
                <li key={x} className="flex gap-3">
                  <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber" />
                  {x}
                </li>
              ))}
            </ul>
          </Step>
        </div>
      </Container>
    </>
  );
}
