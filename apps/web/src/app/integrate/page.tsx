import type { Metadata } from "next";
import type { ReactNode } from "react";
import { CodeBlock } from "@/components/code-block";
import { ArrowRight, ButtonLink, Container, PageHero } from "@/components/ui";
import { NETWORKS, REPO_URL } from "@/lib/config";

export const metadata: Metadata = {
  title: "Integrate",
  description: "Deploy your own Landfall contract, issue invoices, run the relayer and get signed webhooks when they are paid.",
};

const t = NETWORKS.testnet;

const DEPLOY = `git clone ${REPO_URL} && cd landfall
stellar contract build

stellar contract deploy --network testnet --source <your-key> \\
  --wasm target/wasm32v1-none/release/landfall.wasm \\
  -- \\
  --owner <your G address> \\
  --token ${t.usdc} \\
  --transmitter ${t.cctp.messageTransmitter} \\
  --token_messenger ${t.cctp.tokenMessengerMinter} \\
  --local_domain 27`;

const INVOICE = `# 25 USDC, no due date. Amounts have 7 decimals.
# The reference is any 32-byte hash, for example sha256 of your order number.
stellar contract invoke --network testnet --source <your-key> \\
  --id <your contract> \\
  -- create_invoice --amount 250000000 --due 0 --reference <64 hex characters>`;

const RELAYER = `cd services/relayer && npm install

export LANDFALL_CONTRACT=<your contract>
export LANDFALL_OPERATOR=<stellar CLI key name>
export LANDFALL_OPERATOR_ADDRESS=<its G address>
export LANDFALL_SUBMITTER=<stellar CLI key name>
export WEBHOOK_URL=https://your-shop.example/landfall
export WEBHOOK_SECRET=<a long random string>

npm run relayer`;

const EVENT = `POST /landfall
Landfall-Event-Id: 3c37fdc2…            same id on every retry
Landfall-Signature: t=1798104783,v1=<hex HMAC-SHA256>

{
  "id": "3c37fdc2…",
  "type": "invoice.paid",
  "created": "2026-12-24T09:33:06.000Z",
  "data": {
    "network": "testnet",
    "invoice": "8",
    "status": "Paid",
    "received": "10000000",
    "applied": "10000000",
    "surplus": "0",
    "refunded": "0",
    "via": "w-address",
    "stellarTx": "…"
  }
}`;

const VERIFY = `import { createHmac, timingSafeEqual } from "node:crypto";

// rawBody must be the exact bytes you received, before JSON.parse
export function verifyWebhook(rawBody, header, secret) {
  const m = /^t=(\\d+),v1=([0-9a-f]{64})$/.exec(header);
  if (!m || Math.abs(Date.now() / 1000 - Number(m[1])) > 300) return false;
  const expected = createHmac("sha256", secret).update(\`\${m[1]}.\${rawBody}\`).digest();
  return timingSafeEqual(expected, Buffer.from(m[2], "hex"));
}`;

const STEPS = [
  ["deploy", "Deploy your contract"],
  ["invoice", "Create an invoice"],
  ["addresses", "Show the payer where to pay"],
  ["relayer", "Run the relayer"],
  ["webhooks", "Receive webhooks"],
  ["before-you-ship", "Before you ship"],
];

const mono = "break-words font-mono text-[13px] text-ink";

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
      <PageHero eyebrow="Integrate" strong="From your first invoice" muted="to a signed “paid” event on your server.">
        <div className="flex flex-wrap gap-3">
          <ButtonLink href={`${REPO_URL}/tree/main/services/relayer`}>
            Relayer source <ArrowRight />
          </ButtonLink>
          <ButtonLink href="/developers" variant="secondary">
            Contract reference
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
              Each business has its own Landfall contract, so nobody else holds your money. You need Rust and Stellar CLI 30. These are
              Circle&apos;s testnet addresses; start there.
            </p>
            <CodeBlock title="Terminal">{DEPLOY}</CodeBlock>
          </Step>

          <Step n={2}>
            <p>Only the owner can issue invoices. The call returns the invoice number.</p>
            <CodeBlock title="Terminal">{INVOICE}</CodeBlock>
          </Step>

          <Step n={3}>
            <p>Every invoice has these ways in. Offer whichever suits the payer.</p>
            <ul className="divide-y divide-line overflow-hidden rounded-3xl border border-line">
              {(
                [
                  [
                    "W address",
                    <>
                      For Stellar wallets that support it. It is your contract address with the invoice number inside, so you can compute it
                      without a network call: <code className={mono}>invoiceWAddress(contract, id)</code> in{" "}
                      <a className="text-navy-700 underline" href={`${REPO_URL}/blob/main/apps/web/src/lib/strkey.ts`} target="_blank" rel="noreferrer">
                        strkey.ts
                      </a>
                      .
                    </>,
                  ],
                  [
                    "Direct pay",
                    <>
                      A connected Stellar wallet signs <code className={mono}>pay(from, id, amount)</code>. The invoice updates in the same
                      transaction, with no relayer.
                    </>,
                  ],
                  [
                    "CCTP with a hook",
                    <>
                      From an EVM chain, call <code className={mono}>depositForBurnWithHook</code> with the{" "}
                      <a className="text-navy-700 underline" href="/developers#hook">
                        Landfall hook
                      </a>
                      . Add a refund route so an overpayment can go back.
                    </>,
                  ],
                  [
                    "Deposit address",
                    <>
                      The payer just sends USDC on an EVM chain. The factory has one Landfall contract compiled in, so for your own contract
                      you deploy your own factory from <code className={mono}>contracts/evm-depot</code>, then set{" "}
                      <code className={mono}>DEPOT_FACTORY</code> for the relayer.
                    </>,
                  ],
                ] as [string, ReactNode][]
              ).map(([k, d]) => (
                <li key={k} className="grid gap-1.5 p-5 sm:grid-cols-[150px_1fr] sm:gap-5">
                  <span className="font-semibold text-ink">{k}</span>
                  <span className="min-w-0 text-[14.5px]">{d}</span>
                </li>
              ))}
            </ul>
          </Step>

          <Step n={4}>
            <p>
              The relayer settles CCTP payments and credits W-address transfers. First let it act for you by calling{" "}
              <code className={mono}>set_operator</code> as the owner. The operator can match payments and send refunds; it cannot withdraw.
            </p>
            <CodeBlock title="Terminal">{RELAYER}</CodeBlock>
          </Step>

          <Step n={5}>
            <p>
              Each time the relayer credits an invoice, it posts one event: <code className={mono}>invoice.paid</code>,{" "}
              <code className={mono}>invoice.partial</code> or <code className={mono}>invoice.overpaid</code>. Any reply other than 2xx is
              retried, up to five tries in total.
            </p>
            <CodeBlock title="What you receive">{EVENT}</CodeBlock>
            <p>Check the signature before trusting it. This Node.js function also rejects events older than five minutes:</p>
            <CodeBlock title="verify.mjs">{VERIFY}</CodeBlock>
            <p className="text-[14px]">
              Signing, retries and this check are covered by{" "}
              <a className="text-navy-700 underline" href={`${REPO_URL}/blob/main/services/relayer/src/webhooks.test.ts`} target="_blank" rel="noreferrer">
                an automated test
              </a>
              .
            </p>
          </Step>

          <Step n={6}>
            <ul className="space-y-3">
              {[
                "Store each event id and ignore repeats, so a retry never ships an order twice.",
                "Read the invoice from the chain before releasing goods. The contract is the record; a webhook is only a nudge.",
                "Direct pay() payments and refunds don't send a webhook today. Read the invoice for those.",
                "If your server is down for all five tries, that event is not sent again.",
                "Mainnet is in beta: the contracts have not been independently audited.",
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
