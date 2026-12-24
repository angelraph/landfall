/** The shop's two pages. Nothing here is specific to Landfall except what an order shows. */

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const stellarTx = (h) => `https://stellar.expert/explorer/testnet/tx/${esc(h)}`;

const layout = (title, body) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<style>
:root{--ink:#2b2622;--soft:#746a61;--line:#e6ddd2;--bg:#fbf8f4;--clay:#a4532f}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 ui-sans-serif,system-ui,"Segoe UI",sans-serif}
main{max-width:880px;margin:0 auto;padding:28px 20px 64px}header{display:flex;justify-content:space-between;align-items:baseline;gap:16px;margin-bottom:36px}
header a{color:inherit;text-decoration:none;font:600 22px Georgia,serif}h1{font:600 30px/1.2 Georgia,serif;margin:0 0 8px}h2{font-size:16px;margin:28px 0 8px}
p{margin:0 0 12px}.soft{color:var(--soft);font-size:14px}.grid{display:grid;gap:18px;grid-template-columns:repeat(auto-fit,minmax(220px,1fr))}
.card{background:#fff;border:1px solid var(--line);border-radius:16px;padding:20px}.pic{height:130px;border-radius:12px;margin-bottom:14px;display:grid;place-items:center}
.pic i{width:62px;height:66px;border-radius:10px 10px 26px 26px;background:#ffffffc7}button{font:600 15px inherit;border:0;border-radius:999px;background:var(--clay);color:#fff;padding:11px 20px;cursor:pointer}
button:hover{filter:brightness(1.08)}button:disabled{opacity:.6}button:focus-visible,a:focus-visible{outline:3px solid #e3b79f;outline-offset:2px}a{color:var(--clay)}
code{display:block;overflow-wrap:anywhere;background:var(--bg);border:1px solid var(--line);border-radius:10px;padding:10px 12px;font-size:13.5px}
.paid{background:#e7f3ea;border-color:#b9dcc2}.row{display:flex;justify-content:space-between;gap:12px;padding:10px 0;border-top:1px solid var(--line)}
</style></head><body><main><header><a href="/">Kiln &amp; Clay</a><span class="soft">Test shop: test money only</span></header>${body}</main></body></html>`;

export const homePage = (products, orders) =>
  layout(
    "Kiln & Clay",
    `<h1>Small-batch ceramics</h1><p class="soft">Pay in digital dollars (USDC), from whichever network you keep them on.</p>
<div class="grid" style="margin-top:22px">${products
      .map(
        (p) => `<div class="card"><div class="pic" style="background:${p.colour}"><i></i></div><b>${esc(p.name)}</b><p class="soft">${esc(p.price)} USDC</p>
<form method="post" action="/buy/${p.id}" onsubmit="const b=this.querySelector('button');b.disabled=true;b.textContent='Making your order…'"><button>Buy</button></form></div>`,
      )
      .join("")}</div>${
      orders.length
        ? `<h2>Orders</h2><div class="card" style="padding:6px 20px">${orders
            .slice(0, 20)
            .map((o, i) => `<div class="row" ${i ? "" : 'style="border:0"'}><a href="/order/${o.id}">${esc(o.product.name)}</a><span class="soft">${o.status === "paid" ? "Paid" : "Waiting for payment"}</span></div>`)
            .join("")}</div>`
        : ""
    }`,
  );

const STAGES = {
  sent: "Payment sent. Waiting for it to leave Base…",
  moving: "On its way to Stellar…",
  approved: "Almost there…",
  paid: "Arrived. Checking it…",
};

export function orderPage(o, contract) {
  const paid = o.status === "paid";
  const eventLine = { "invoice.paid": "Paid in full", "invoice.overpaid": "Paid, with a little extra", "invoice.partial": "Part paid", "invoice.refunded": "Extra sent back" };
  return layout(
    `Order ${o.id}`,
    `<h1>${paid ? "Thank you, it's paid" : "Your order"}</h1><p class="soft">Order ${o.id} · ${esc(o.product.name)} · ${esc(o.product.price)} USDC</p>
<div class="grid" style="margin-top:20px">
${
  paid
    ? `<div class="card paid"><b>We're wrapping your ${esc(o.product.name.toLowerCase())}.</b><p class="soft" style="margin-top:6px">The shop checked invoice ${o.invoice} on Stellar before marking this order paid.</p>${
        o.extra ? `<p>You sent ${esc(o.extra)} USDC too much. <a href="https://landfall-tau.vercel.app/pay?m=${esc(contract)}&id=${o.invoice}&net=testnet">See it on your invoice</a>.</p>` : ""
      }</div>`
    : `<div class="card"><b id="stage" role="status">${STAGES[o.stage] ?? "Waiting for your payment"}</b>
<h2>From Base or Arbitrum, or an exchange</h2><p class="soft">Send ${esc(o.toSend)} USDC (the cent covers the transfer fee) to:</p><code>${esc(o.pay.deposit[0].address)}</code>
<h2>From a Stellar wallet</h2><p class="soft">Send ${esc(o.product.price)} USDC to (no memo):</p><code>${esc(o.pay.stellar.address)}</code>
<p style="margin-top:16px"><a href="${esc(o.pay.link)}" target="_blank" rel="noreferrer">Or pay on Landfall's page</a></p></div>`
}
<div class="card"><b>What happened</b>
<div class="row" style="border:0"><span>Invoice ${o.invoice} created</span><a href="${stellarTx(o.invoiceTx)}" target="_blank" rel="noreferrer">See it</a></div>
${o.demo ? `<div class="row"><span>${esc(o.demo.amount)} USDC sent on Base</span><a href="${esc(o.demo.url)}" target="_blank" rel="noreferrer">See it</a></div>` : ""}
${o.events.map((e) => `<div class="row"><span>${esc(eventLine[e.type] ?? e.type)}</span><a href="${stellarTx(e.tx)}" target="_blank" rel="noreferrer">See it</a></div>`).join("")}
${
  paid || o.demo
    ? ""
    : `<form method="post" action="/order/${o.id}/demo" style="margin-top:14px" onsubmit="const b=this.querySelector('button');b.disabled=true;b.textContent='Paying…'"><p class="soft">No test money? A demo customer can pay with real test USDC on Base.</p><button>Pay as the demo customer</button></form>`
}</div></div>
${
  paid
    ? ""
    : `<script>const S=${JSON.stringify(STAGES)};setInterval(async()=>{try{const r=await(await fetch("/order/${o.id}/status")).json();if(r.status==="paid")location.reload();else if(S[r.stage])document.getElementById("stage").textContent=S[r.stage]}catch{}},2500)</script>`
}`,
  );
}
