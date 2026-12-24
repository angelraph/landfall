// Generated types sit beside the code; TypeScript won't overwrite them, so remove the old ones first.
import { readdirSync, rmSync } from "node:fs";
const src = new URL("src/", import.meta.url);
for (const f of readdirSync(src)) if (f.endsWith(".d.ts")) rmSync(new URL(f, src));
