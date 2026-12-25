// Records the live site in a real browser: node record.mjs [clip…]
// Each clip becomes public/clips/<name>.mp4 at true speed, plus src/clips/<name>.json with the clicks and named moments.
import { execFileSync } from "node:child_process";
import { existsSync, linkSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";

const SITE = process.env.SITE ?? "https://landfall-tau.vercel.app";
const W = 1280, H = 720, SCALE = 1.5, FPS = 30; // laptop layout, 1080p pixels
const root = `${process.env.LOCALAPPDATA}/ms-playwright/chromium-1259`;
const exe = process.env.CHROME ?? ["chrome-win64", "chrome-win"].map((d) => `${root}/${d}/chrome.exe`).find(existsSync);
const FFMPEG = process.env.FFMPEG ?? "node_modules/@remotion/compositor-win32-x64-msvc/ffmpeg.exe"; // comes with Remotion
const browser = await chromium.launch({ executablePath: exe, args: [`--force-device-scale-factor=${SCALE}`, `--window-size=${W + 16},${H + 95}`] }); // the extra is the window frame
mkdirSync("public/clips", { recursive: true });
mkdirSync("src/clips", { recursive: true });

async function clip(name, url, act) {
  const dir = `frames/${name}`;
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const ctx = await browser.newContext({ viewport: null }); // emulated scaling would record at 720p
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(SITE + url, { waitUntil: "load" });
  const inner = await page.evaluate(() => `${innerWidth}x${innerHeight}`);
  if (inner !== `${W}x${H + 1}`) throw new Error(`The page is ${inner}: adjust --window-size`);
  await page.waitForTimeout(1500);
  const cdp = await ctx.newCDPSession(page);
  const frames = [];
  let recording = true;
  cdp.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
    if (!recording) return;
    const file = `${String(frames.length).padStart(5, "0")}.jpg`;
    writeFileSync(`${dir}/${file}`, Buffer.from(data, "base64"));
    frames.push({ file, at: metadata.timestamp });
    cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92 });
  for (let i = 0; !frames.length && i < 100; i++) { // a busy computer can take a while to send the first one
    await page.mouse.move(W * 0.62, H * 0.7 + (i % 2));
    await page.waitForTimeout(200);
  }
  const zero = frames[0].at;
  const now = () => Date.now() / 1000 - zero;
  const cursor = [{ t: 0, x: W * 0.62, y: H * 0.7 }], marks = {};
  const me = {
    page,
    mark: (m) => { marks[m] = +now().toFixed(3); },
    wait: (ms) => page.waitForTimeout(ms),
    /** Scroll so `target` (a locator or a pixel position) sits `from` the top of the window. */
    async scroll(target, ms = 900, from = 0.4) {
      const by = typeof target === "number" ? target - (await page.evaluate(() => scrollY)) : (await target.boundingBox()).y - H * from;
      await page.evaluate(([d, ms]) => new Promise((done) => {
        const a = scrollY, t0 = performance.now(), ease = (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
        const step = (t) => { const p = Math.min(1, (t - t0) / ms); scrollTo({ top: a + d * ease(p), behavior: "instant" }); if (p < 1) requestAnimationFrame(step); else done(); };
        requestAnimationFrame(step);
      }), [by, ms]);
      await page.waitForTimeout(150);
    },
    async move(target) {
      const b = await target.boundingBox();
      const x = b.x + Math.min(b.width / 2, 160), y = b.y + b.height / 2;
      cursor.push({ t: now(), x: cursor.at(-1).x, y: cursor.at(-1).y });
      await page.mouse.move(x, y, { steps: 18 });
      await page.waitForTimeout(450);
      cursor.push({ t: now(), x, y });
    },
    async click(target) {
      await me.move(target);
      await page.waitForTimeout(150);
      cursor.push({ ...cursor.at(-1), t: now(), click: true });
      await target.click();
    },
    async type(target, text) {
      await me.click(target);
      await target.fill("");
      await page.keyboard.type(text, { delay: 60 });
      await page.waitForTimeout(250);
    },
  };
  let result;
  try {
    result = await act(me);
  } catch (e) {
    await page.screenshot({ path: `frames/${name}-failed.png` });
    throw new Error(`${name}: ${e.message}`);
  }
  await page.waitForTimeout(700);
  const seconds = now();
  recording = false;
  await cdp.send("Page.stopScreencast");
  if (errors.length) throw new Error(`${name}: page error ${errors[0]}`);
  // The browser sends a frame only when something changes, so take the newest one for each 1/30 second.
  for (let i = 0, k = 0; i < seconds * FPS; i++) {
    while (frames[k + 1] && frames[k + 1].at - zero <= i / FPS) k++;
    linkSync(`${dir}/${frames[k].file}`, `${dir}/s${String(i).padStart(5, "0")}.jpg`);
  }
  encode(dir, name);
  writeFileSync(`src/clips/${name}.json`, JSON.stringify({ seconds: +seconds.toFixed(2), marks, cursor: cursor.map((c) => ({ ...c, t: +c.t.toFixed(3), x: Math.round(c.x), y: Math.round(c.y) })) }, null, 1));
  rmSync(dir, { recursive: true, force: true });
  console.log(name, seconds.toFixed(1) + "s", frames.length, "frames", JSON.stringify(marks));
  await ctx.close();
  return result;
}

function encode(dir, name) {
  execFileSync(FFMPEG, ["-y", "-loglevel", "error", "-framerate", String(FPS), "-i", `${dir}/s%05d.jpg`,
    "-threads", "2", "-c:v", "libx264", "-crf", "16", "-preset", "veryfast", "-g", "15", "-pix_fmt", "yuv420p", `public/clips/${name}.mp4`], { stdio: "inherit" });
}

const clips = {
  /** The home page and the first click. */
  home: () => clip("home", "/", async ({ page, mark, wait, click }) => {
    mark("home");
    await wait(2600);
    await click(page.locator("main").getByRole("link", { name: /try it now/i }).first());
    await page.getByPlaceholder("Ada Design Studio").waitFor();
    mark("form");
    await wait(600);
  }),
  /** A new user's whole journey on the test network, with real transactions. The customer's page is recorded along the way. */
  journey: () => clip("journey", "/", async ({ page, mark, wait, scroll, click, type }) => {
    mark("home");
    await wait(2600);
    await click(page.locator("main").getByRole("link", { name: /try it now/i }).first());
    await page.getByPlaceholder("Ada Design Studio").waitFor();
    await wait(900);
    await scroll(page.getByPlaceholder("Ada Design Studio"), 900, 0.3);
    mark("form");
    await type(page.getByPlaceholder("Ada Design Studio"), "Ada Design Studio");
    await type(page.getByPlaceholder("Website design"), "Logo design");
    const create = page.getByRole("button", { name: "Create my invoice" });
    await scroll(create, 800, 0.7);
    await click(create);
    mark("creating");
    await page.getByText("Your invoice is ready to share").waitFor({ timeout: 90_000 });
    mark("ready");
    await wait(2500);
    const link = await page.getByRole("link", { name: "See what they see" }).getAttribute("href");
    await clips.customer(link);
    mark("resume");
    await wait(600);
    await click(page.getByRole("button", { name: "Pay as a customer" }));
    mark("paying");
    await page.getByText("You got paid").waitFor({ timeout: 150_000 });
    mark("paid");
    await wait(4500);
    mark("refundStart");
    await click(page.getByRole("button", { name: "Send back the extra" }));
    mark("refunding");
    await page.getByText("Arrived on Base").waitFor({ timeout: 150_000 });
    mark("returned");
    await wait(4500);
    const links = await page.locator("aside a[href*='/tx/']").evaluateAll((a) => a.map((x) => `${x.textContent.trim()} ${x.href}`));
    writeFileSync("src/clips/journey-links.json", JSON.stringify({ link, links }, null, 1));
    console.log(links.join("\n"));
  }),
  customer: (link) => clip("customer", link ?? JSON.parse(readFileSync("src/clips/journey-links.json", "utf8")).link, async ({ page, mark, wait, scroll, click }) => {
    const app = page.getByRole("button", { name: /In an exchange or app/ });
    await app.waitFor();
    await scroll(app, 700, 0.42);
    mark("question");
    await wait(3800);
    await click(app);
    await page.getByRole("button", { name: "Copy address" }).waitFor({ timeout: 20_000 });
    await scroll(page.getByRole("button", { name: "Copy address" }), 1000, 0.6);
    mark("address");
    await wait(4500);
  }),
  receipt: () => clip("receipt", "/receipt?id=3&net=mainnet", async ({ page, mark, wait, scroll }) => {
    await page.getByText(/Paid/).first().waitFor({ timeout: 30_000 });
    await wait(2500);
    mark("top");
    await wait(4500);
    const max = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    await scroll(Math.min(520, max), 1600);
    mark("history");
    await wait(6000);
  }),
  desk: () => clip("desk", "/desk?net=mainnet", async ({ page, mark, wait, scroll }) => {
    await page.getByText("#0003").first().waitFor({ timeout: 40_000 });
    await scroll(120, 500);
    await wait(1500);
    mark("top");
    await wait(2500);
    await scroll(page.getByText("Activity", { exact: true }).first(), 1500, 0.18);
    mark("activity");
    await wait(4500);
  }),
  passkey: () => clip("passkey", "/try", async ({ page, mark, wait, scroll, click }) => {
    const only = page.getByText("Only you", { exact: true });
    await scroll(only, 700, 0.5);
    mark("start");
    await wait(600);
    await click(only);
    await wait(3500);
  }),
  developers: () => clip("developers", "/integrate", async ({ page, mark, wait, scroll }) => {
    const code = page.getByText("checkout.js").first();
    await scroll(code, 900, 0.16);
    mark("kit");
    await wait(3000);
    await scroll(page.getByText("Any x402 client").first(), 1600, 0.3);
    mark("x402");
    await wait(4000);
  }),
  verify: () => clip("verify", "/verify", async ({ page, mark, wait, scroll }) => {
    await scroll(page.getByRole("button", { name: /Check/ }).first(), 500, 0.2);
    await wait(400);
    await page.getByRole("button", { name: "Check again" }).click({ timeout: 60_000 });
    mark("start");
    await page.getByText(/Checking/).first().waitFor();
    await page.getByText(/70 of 70 claims/).waitFor({ timeout: 120_000 });
    mark("done");
    await wait(2500);
    await wait(1500);
  }),
};

const wanted = process.argv.slice(2);
try {
  for (const name of wanted.length ? wanted : ["home", "journey", "receipt", "desk", "passkey", "developers", "verify"]) await clips[name]();
} finally {
  await browser.close();
}
