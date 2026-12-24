// Writes the captions (landfall-demo.srt, for YouTube) and TRANSCRIPT.md from the same timing the video uses.
import { writeFileSync } from "node:fs";
import { SCENES } from "./src/captions.js";

const stamp = (s) => new Date(Math.round(s * 1000)).toISOString().slice(11, 23).replace(".", ",");
const lines = SCENES.flatMap((s) => s.captions.map((c) => ({ at: s.start + c.at, until: s.start + c.until, text: c.text })));
writeFileSync("landfall-demo.srt", lines.map((l, i) => `${i + 1}\n${stamp(l.at)} --> ${stamp(l.until)}\n${l.text}\n`).join("\n"));
writeFileSync("TRANSCRIPT.md", `# Landfall demo video: transcript\n\n${SCENES.map((s) => `**${stamp(s.start).slice(3, 8)}** ${s.captions.map((c) => c.text).join(" ")}`).join("\n\n")}\n`);
