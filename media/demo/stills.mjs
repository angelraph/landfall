// Checks the edit without a full render: node stills.mjs [scene[@seconds]…]. Pictures go to out/stills.
import { existsSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { bundle } from "@remotion/bundler";
import { openBrowser, renderStill, selectComposition } from "@remotion/renderer";
import { FPS, SCENES } from "./src/captions.js";

const root = `${process.env.LOCALAPPDATA}/ms-playwright/chromium-1259`;
const browserExecutable = process.env.CHROME ?? ["chrome-win64", "chrome-win"].map((d) => `${root}/${d}/chrome.exe`).find(existsSync);
const options = { browserExecutable, chromeMode: "chrome-for-testing", logLevel: "error", timeoutInMilliseconds: 90_000 };
mkdirSync("out/stills", { recursive: true });
const serveUrl = await bundle({ entryPoint: "src/index.jsx", outDir: resolve("out/bundle") });
const puppeteerInstance = await openBrowser("chrome", options);
const composition = await selectComposition({ serveUrl, id: "Demo", puppeteerInstance, ...options });
const asked = process.argv.slice(2);
for (const a of asked.length ? asked : SCENES.map((s) => s.id)) {
  const [id, sec] = a.split("@"), s = SCENES.find((x) => x.id === id);
  const at = sec ? Number(sec) : s.length - 0.7;
  await renderStill({ composition, serveUrl, puppeteerInstance, frame: Math.round((s.start + at) * FPS), output: `out/stills/${id}-${at.toFixed(1)}.jpg`, imageFormat: "jpeg", jpegQuality: 80, scale: 0.5, ...options });
  console.log(id, at.toFixed(1));
}
await puppeteerInstance.close({ silent: true });
