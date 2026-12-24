// A quiet bed of slow chords, made here so there is nothing to license: node music.mjs
import { writeFileSync } from "node:fs";

const RATE = 32000, SECONDS = 170, BAR = 8;
const hz = (n) => 440 * 2 ** ((n - 69) / 12);
const CHORDS = [[50, 57, 62, 66, 69], [47, 54, 62, 66, 71], [43, 55, 59, 62, 69], [45, 57, 61, 64, 71]]; // D, Bm, Gmaj9, A9
const PLUCK = [74, 78, 81, 78, 76, 81, 78, 73];
const n = RATE * SECONDS, left = new Float32Array(n), right = new Float32Array(n);

for (let bar = 0; bar * BAR < SECONDS; bar++) {
  const start = bar * BAR * RATE, long = (BAR + 3) * RATE;
  CHORDS[bar % 4].forEach((note, v) => {
    for (const [detune, out] of [[0.9985, left], [1.0015, right]]) {
      const w = (2 * Math.PI * hz(note) * detune) / RATE;
      for (let i = 0; i < long && start + i < n; i++) {
        const t = i / RATE, env = Math.min(1, t / 2.5) * Math.min(1, (BAR + 3 - t) / 3);
        out[start + i] += env * (0.16 - v * 0.018) * (Math.sin(w * i) + 0.22 * Math.sin(2 * w * i + v));
      }
    }
  });
  for (let k = 0; k < 8; k++) {
    const at = start + k * RATE, w = (2 * Math.PI * hz(PLUCK[(k + bar * 3) % 8])) / RATE, pan = 0.35 + 0.3 * (k % 2);
    for (let i = 0; i < 1.6 * RATE && at + i < n; i++) {
      const s = 0.05 * Math.min(1, i / 200) * Math.exp((-3.2 * i) / RATE) * Math.sin(w * i);
      left[at + i] += s * (1 - pan);
      right[at + i] += s * pan;
    }
  }
}
const data = Buffer.alloc(n * 4);
for (let i = 0; i < n; i++) {
  data.writeInt16LE(Math.round(Math.tanh(left[i]) * 30000), i * 4);
  data.writeInt16LE(Math.round(Math.tanh(right[i]) * 30000), i * 4 + 2);
}
const h = Buffer.alloc(44);
h.write("RIFF", 0); h.writeUInt32LE(36 + data.length, 4); h.write("WAVEfmt ", 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22);
h.writeUInt32LE(RATE, 24); h.writeUInt32LE(RATE * 4, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write("data", 36); h.writeUInt32LE(data.length, 40);
writeFileSync("public/music.wav", Buffer.concat([h, data]));
