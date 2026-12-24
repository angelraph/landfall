import script from "../script.json" with { type: "json" };
import voice from "./voice.json" with { type: "json" };

export const FPS = 30;
const LEAD = 0.45; // quiet before the voice in each scene
const TAIL = { intro: 0.9, idea: 1.0, pay: 1.6, refund: 1.4, mainnet: 1.2, honest: 0.9, outro: 3.4 };

/** The spoken text is written for the voice. This is how it should read. */
const shown = (t) => t.replace(/A\.I\./g, "AI").replace(/x 4 0 2/g, "x402").replace("twenty-fourth of December", "24th of December");

/** When each character position of the text is spoken, from the word times the voice returned. */
function clock({ text }, { words, seconds }) {
  const low = text.toLowerCase();
  const points = [];
  let from = 0;
  for (const w of words) {
    const i = low.indexOf(w.word.toLowerCase(), from);
    if (i < 0) continue;
    points.push([i, w.at]);
    from = i + w.word.length;
  }
  return (pos) => points.find(([i]) => i >= pos)?.[1] ?? seconds;
}

let cursor = 0;
export const SCENES = script.scenes.map((s) => {
  const v = voice[s.id];
  const at = clock(s, v);
  const length = LEAD + v.seconds + (TAIL[s.id] ?? 0.6);
  const scene = {
    id: s.id,
    text: s.text,
    start: cursor,
    length,
    voiceAt: LEAD,
    /** Seconds into the scene when this phrase is said. */
    says: (phrase) => {
      const i = s.text.indexOf(phrase);
      if (i < 0) throw new Error(`${s.id}: "${phrase}" is not in the script`);
      return LEAD + at(i);
    },
    captions: phrases(s.text).map(([i, text]) => ({ at: LEAD + at(i), text: shown(text) })),
  };
  scene.captions.forEach((c, k) => { c.until = scene.captions[k + 1]?.at ?? LEAD + v.seconds + 0.35; });
  cursor += length;
  return scene;
});
export const SECONDS = cursor;

/** One line per sentence. A long one is split where the parts come out most even, preferably after a comma. */
function phrases(text) {
  const split = (at, line) => {
    if (line.length <= 60) return [[at, line]];
    const cut = [...line.matchAll(/ /g)].map((m) => m.index).sort((a, b) => cost(line, a) - cost(line, b))[0];
    return [...split(at, line.slice(0, cut)), ...split(at + cut + 1, line.slice(cut + 1))];
  };
  return [...text.matchAll(/(?:A\.I\.|[^.?!])+[.?!]+/g)].flatMap((m) => {
    const lead = m[0].length - m[0].trimStart().length;
    return split(m.index + lead, m[0].trim());
  });
}
function cost(line, i) {
  return Math.abs(i - line.length / 2) - (/[,:]/.test(line[i - 1]) ? 14 : 0);
}
