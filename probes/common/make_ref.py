"""Эталон диктора для страниц 0.2 и 0.3: Kokoro по проверенному пиньиню, с точными границами слогов."""
import json
import sys
from pathlib import Path

HERE = Path(__file__).parent
sys.path[:0] = [str(HERE), str(HERE.parent / "tones")]
import soundfile as sf
from kokoro_zh import DATA, Kokoro
from tonelib import pitch, speaker_stats, to_mono16

out = DATA / "probes" / "ref"
out.mkdir(parents=True, exist_ok=True)
k = Kokoro(6)
todo = [(i["id"], i["syl"], 0.85) for i in json.loads((HERE.parent / "tones/items.json").read_text(encoding="utf-8"))]
todo += [(p["id"], p["pinyin"].split(), 0.9) for p in json.loads((HERE / "phrases.json").read_text(encoding="utf-8"))["phrases"]]
idx, f0 = {}, []
for key, syl, speed in todo:
    x, b = k.say(syl + ["."], "zf_001", speed)
    sf.write(out / f"{key}.wav", x, 24000)
    f0.append(pitch(to_mono16(x, 24000))[1])
    idx[key] = {"file": f"{key}.wav", "syl": syl, "bounds": [[round(a, 3), round(c, 3)] for a, c in b]}
st = speaker_stats(f0)
for v in idx.values():
    v["stats"] = st
(out / "index.json").write_text(json.dumps(idx, ensure_ascii=False), encoding="utf-8")
print("эталонов", len(idx), st)
