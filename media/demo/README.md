# The demo video

Everything needed to make it again. The site, the transactions and the clicks are real; diagrams are marked "Illustration", and waits that are sped up say so on screen.

```bash
npm install && pip install edge-tts
npm run voice        # script.json to speech, with Microsoft's online voices
node music.mjs       # a quiet background track, generated here
npm run record       # drives the live site in Chromium (each run makes real testnet payments)
npm run render       # out/landfall-demo.mp4, in pieces, so it can be stopped and started again
node transcript.mjs  # captions and transcript
```

The fonts are Inter and JetBrains Mono (SIL Open Font License), copied to `public/fonts/inter.woff2` and `jetbrains.woff2`. `CHROME` and `FFMPEG` set other paths for the browser and the encoder; the defaults are for Windows.

- [Transcript](TRANSCRIPT.md)
- Mainnet times and amounts in the video: [docs/EVIDENCE.md](../../docs/EVIDENCE.md), "Mainnet, settled by the hosted service"
