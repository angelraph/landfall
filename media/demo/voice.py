"""Reads script.json aloud with edge-tts (Microsoft's online voices): public/voice/<scene>.mp3, and src/voice.json with the
time of each word. Scenes whose words haven't changed are kept. The service sometimes sends nothing, so just run it again."""
import asyncio, json, pathlib, time
import edge_tts

here = pathlib.Path(__file__).parent
script = json.loads((here / "script.json").read_text(encoding="utf-8"))
out = here / "public" / "voice"
out.mkdir(parents=True, exist_ok=True)
(here / "src").mkdir(exist_ok=True)
index = here / "src" / "voice.json"
timing = json.loads(index.read_text(encoding="utf-8")) if index.exists() else {}


async def say(scene):
    words, audio = [], bytearray()
    async for part in edge_tts.Communicate(scene["text"], script["voice"], rate="-2%", boundary="WordBoundary").stream():
        if part["type"] == "audio":
            audio += part["data"]
        elif part["type"] == "WordBoundary":
            words.append({"at": part["offset"] / 1e7, "for": part["duration"] / 1e7, "word": part["text"]})
    (out / f"{scene['id']}.mp3").write_bytes(audio)
    timing[scene["id"]] = {"key": script["voice"] + scene["text"], "seconds": round(words[-1]["at"] + words[-1]["for"], 3), "words": words}
    index.write_text(json.dumps(timing, indent=1), encoding="utf-8")


stop, missing = time.time() + 80, list(script["scenes"])
while missing and time.time() < stop:
    scene = missing.pop(0)
    if timing.get(scene["id"], {}).get("key") == script["voice"] + scene["text"]:
        continue
    try:
        asyncio.run(asyncio.wait_for(say(scene), 20))
    except (edge_tts.exceptions.NoAudioReceived, asyncio.TimeoutError, OSError) as e:
        print("  again:", scene["id"], type(e).__name__)
        missing.append(scene)
        time.sleep(2)

for s in script["scenes"]:
    print(f"{s['id']:9}", timing.get(s["id"], {}).get("seconds", "MISSING"))
print("total", round(sum(timing[s["id"]]["seconds"] for s in script["scenes"] if s["id"] in timing), 1))
raise SystemExit(1 if missing else 0)
