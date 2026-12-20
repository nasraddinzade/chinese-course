"""Эталон диктора для страниц 0.2 и 0.3.

Одиночные слоги — живой диктор (Chen Wang, audio-cmn, CC BY-SA 4.0): вне фразы Kokoro путает тоны.
Слова — живой диктор (Yue Tan, audio-cmn, CC BY-SA 4.0), границы слогов переносятся с Kokoro.
Фразы — Kokoro по проверенному пиньиню, с точными границами слогов.
"""
import json
import sys
from pathlib import Path

HERE = Path(__file__).parent
sys.path[:0] = [str(HERE), str(HERE.parent / "tones")]
sys.stdout.reconfigure(encoding="utf-8")
import soundfile as sf
from kokoro_zh import DATA, Kokoro
from tonelib import pitch, speaker_stats, to_mono16, transfer_bounds, trim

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
yue_dir = human.parent / "yue"
yue = speaker_stats([pitch(wav(f))[1] for f in sorted(yue_dir.glob("*.mp3"))[::2]])
todo = []
for i in items:
    if len(i["syl"]) == 1:
        continue
    f = yue_dir / f"{i['text']}.mp3"
    if not f.exists():
        todo.append((i["id"], i["syl"], 1.0))
        print("нет живой записи, берётся Kokoro:", i["text"])
        continue
    x = wav(f)
    k0, b = k.say(i["syl"] + ["."], "zf_001", 1.0)
    bounds = transfer_bounds(to_mono16(k0, 24000), x, b)
    sf.write(out / f"{i['id']}.wav", x * 0.5 / abs(x).max(), 16000)
    idx[i["id"]] = {"file": f"{i['id']}.wav", "syl": i["syl"], "bounds": [[round(a, 3), round(c, 3)] for a, c in bounds], "stats": yue, "by": "Yue Tan"}
todo += [(p["id"], p["pinyin"].split(), 1.0) for p in json.loads((HERE / "phrases.json").read_text(encoding="utf-8"))["phrases"]]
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
