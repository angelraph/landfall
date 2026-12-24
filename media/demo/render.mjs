// The full video: node render.mjs [fresh]. It renders in pieces and keeps the finished ones, so it can be stopped and
// started again. Use "fresh" after changing the edit.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, renameSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";

const FFMPEG = process.env.FFMPEG ?? "node_modules/@remotion/compositor-win32-x64-msvc/ffmpeg.exe";
const root = `${process.env.LOCALAPPDATA}/ms-playwright/chromium-1259`;
const browserExecutable = process.env.CHROME ?? ["chrome-win64", "chrome-win"].map((d) => `${root}/${d}/chrome.exe`).find(existsSync);
const options = { browserExecutable, chromeMode: "chrome-for-testing", logLevel: "error", timeoutInMilliseconds: 120_000 };
const PIECE = 300, fresh = process.argv[2] === "fresh";
const say = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

mkdirSync("out/pieces", { recursive: true });
const serveUrl = await bundle({ entryPoint: "src/index.jsx", outDir: resolve("out/bundle") });
const composition = await selectComposition({ serveUrl, id: "Demo", ...options });
const common = { composition, serveUrl, offthreadVideoCacheSizeInBytes: 200 * 1024 * 1024, ...options };

const total = composition.durationInFrames, pieces = [];
for (let from = 0; from < total; from += PIECE) {
  const file = `out/pieces/${String(from).padStart(5, "0")}.mp4`;
  pieces.push(file);
  if (!fresh && existsSync(file)) continue;
  await renderMedia({ ...common, codec: "h264", crf: 19, muted: true, concurrency: 2, frameRange: [from, Math.min(total, from + PIECE) - 1], outputLocation: "out/piece.mp4" });
  renameSync("out/piece.mp4", file);
  say(`${Math.min(total, from + PIECE)} of ${total} frames`);
}
await renderMedia({ ...common, codec: "wav", concurrency: 2, outputLocation: "out/sound.wav" });
say("sound");
writeFileSync("out/pieces/list.txt", pieces.map((p) => `file '${p.split("/").pop()}'`).join("\n"));
execFileSync(FFMPEG, ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", "out/pieces/list.txt", "-i", "out/sound.wav", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "out/landfall-demo.mp4"], { stdio: "inherit" });
say("done: out/landfall-demo.mp4");
