// The site's icon as a square PNG, for profiles that don't take SVG: node logo.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright-core";

const root = `${process.env.LOCALAPPDATA}/ms-playwright/chromium-1259`;
const executablePath = process.env.CHROME ?? ["chrome-win64", "chrome-win"].map((d) => `${root}/${d}/chrome.exe`).find(existsSync);
const svg = Buffer.from(readFileSync("../../apps/web/src/app/icon.svg")).toString("base64");

mkdirSync("out", { recursive: true });
const browser = await chromium.launch({ executablePath });
const page = await browser.newPage({ viewport: { width: 512, height: 512 } });
await page.setContent(`<body style="margin:0;background:#fff"><img width="512" height="512" src="data:image/svg+xml;base64,${svg}">`);
await page.waitForFunction(() => document.images[0].complete);
await page.screenshot({ path: "out/logo.png" });
await browser.close();
