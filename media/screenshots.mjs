/**
 * Retakes the README's pictures from a running site. Everything in them is live: a new test business, a real test payment.
 *   npm i --no-save playwright-core && node media/screenshots.mjs https://landfall-tau.vercel.app
 * CHROME can point at another Chrome or Chromium.
 */
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";

const base = process.argv[2] ?? "http://localhost:3000";
const out = new URL("./screens/", import.meta.url);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: "chrome" });
const open = async (path, height = 860) => {
  const page = await (await browser.newContext({ viewport: { width: 1280, height } })).newPage();
  await page.goto(base + path);
  return page;
};
const shot = async (page, name) => {
  await page.waitForTimeout(900);
  await page.screenshot({ path: new URL(`${name}.png`, out).pathname.replace(/^\/([A-Z]:)/, "$1") });
  console.log(name);
};
const down = (page, y) => page.evaluate((v) => window.scrollTo({ top: v, behavior: "instant" }), y);

async function journey() {
  const page = await open("/try");
  await page.getByLabel("Your business name").fill("Ada Design Studio");
  await page.getByLabel("What is the invoice for?").fill("Website design");
  await page.getByRole("button", { name: /Create my invoice/ }).click();
  await page.getByText("Your invoice is ready to share").waitFor({ timeout: 90_000 });
  const pay = await page.getByRole("link", { name: "See what they see" }).getAttribute("href");
  const customer = await open(pay, 940);
  await customer.getByText("Website design").first().waitFor({ timeout: 30_000 });
  await shot(customer, "pay");
  await page.getByRole("button", { name: "Pay as a customer" }).click();
  await page.getByRole("button", { name: "Send back the extra" }).waitFor({ timeout: 120_000 });
  await shot(page, "try");
  await page.goto(`${base}/desk?m=${new URL(base + pay).searchParams.get("m")}&net=testnet`);
  await page.getByText("Overpaid").first().waitFor({ timeout: 90_000 });
  await down(page, 0);
  await shot(page, "desk");
}
async function pages() {
  let page = await open("/", 780);
  await page.waitForTimeout(6000);
  await shot(page, "home");
  page = await open("/check", 1050);
  await page.getByRole("button", { name: "Fake dollars" }).click();
  await page.getByRole("heading", { name: "This is fake money" }).waitFor({ timeout: 30_000 });
  await shot(page, "check");
  page = await open("/statement", 1150);
  await page.getByRole("link", { name: "See an example" }).click();
  await page.getByText("Checked just now").waitFor({ timeout: 30_000 });
  await shot(page, "statement");
  page = await open("/challenge");
  await page.getByRole("button", { name: /^Try all/ }).click();
  await page.getByText("7 of 7 attacks refused").waitFor({ timeout: 60_000 });
  await page.getByText("Allowed. Nothing was sent").waitFor({ timeout: 20_000 });
  await down(page, 520);
  await shot(page, "challenge");
}
const results = await Promise.allSettled([journey(), pages()]);
await browser.close();
for (const r of results) if (r.status === "rejected") throw r.reason;
