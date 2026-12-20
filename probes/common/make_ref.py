"""Эталон диктора для страниц 0.2 и 0.3.

Одиночные слоги — живой диктор (Chen Wang, audio-cmn, CC BY-SA 4.0): вне фразы Kokoro путает тоны.
Слова и фразы — Kokoro по проверенному пиньиню, с точными границами слогов.
"""
import json
import sys
from pathlib import Path

HERE = Path(__file__).parent
sys.path[:0] = [str(HERE), str(HERE.parent / "tones")]
sys.stdout.reconfigure(encoding="utf-8")
import soundfile as sf
from kokoro_zh import DATA, Kokoro
from tonelib import pitch, speaker_stats, to_mono16, trim

out = DATA / "probes" / "ref"
out.mkdir(parents=True, exist_ok=True)
idx = {}


def wav(f):
    x, sr = sf.read(f)
    return trim(to_mono16(x, sr))


items = json.loads((HERE.parent / "tones/items.json").read_text(encoding="utf-8"))
human = DATA / "probes" / "tones" / "human" / "chen"
chen = speaker_stats([pitch(wav(f))[1] for f in sorted(human.glob("*.mp3"))])
for i in items:
    if len(i["syl"]) == 1:
        x = wav(human / f"{i['id']}.mp3")
        x = x * 0.5 / abs(x).max()
        sf.write(out / f"{i['id']}.wav", x, 16000)
        idx[i["id"]] = {"file": f"{i['id']}.wav", "syl": i["syl"], "bounds": [[0.0, round(len(x) / 16000, 3)]], "stats": chen, "by": "Chen Wang"}

k, f0, made = Kokoro(6), [], []
todo = [(i["id"], i["syl"], 0.85) for i in items if len(i["syl"]) > 1]
todo += [(p["id"], p["pinyin"].split(), 0.9) for p in json.loads((HERE / "phrases.json").read_text(encoding="utf-8"))["phrases"]]
for key, syl, speed in todo:
    x, b = k.say(syl + ["."], "zf_001", speed)
    sf.write(out / f"{key}.wav", x, 24000)
    f0.append(pitch(to_mono16(x, 24000))[1])
    idx[key] = {"file": f"{key}.wav", "syl": syl, "bounds": [[round(a, 3), round(c, 3)] for a, c in b], "by": "Kokoro zf_001"}
    made.append(key)
st = speaker_stats(f0)
for key in made:
    idx[key]["stats"] = st
(out / "index.json").write_text(json.dumps(idx, ensure_ascii=False), encoding="utf-8")
print("эталонов", len(idx), "живых", len(idx) - len(made))
