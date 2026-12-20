"""Участник «kokoro-pinyin»: тот же Kokoro и те же голоса, но вместо иероглифов подаётся проверенный пиньинь."""
import json
import sys
import time
from pathlib import Path

HERE = Path(__file__).parent
sys.path[:0] = [str(HERE.parent / "common")]
sys.stdout.reconfigure(encoding="utf-8")
import soundfile as sf
from kokoro_zh import DATA, Kokoro

INNER = {"p24": {10: ","}}  # в этой фразе есть цифры, поэтому место запятой задано вручную
k = Kokoro(3)
rows = []
for v in ("zf_001", "zm_010"):
    d = DATA / "probes" / "tts" / "kokoro-pinyin" / v
    d.mkdir(parents=True, exist_ok=True)
    for p in json.loads((HERE.parent / "common/phrases.json").read_text(encoding="utf-8"))["phrases"]:
        syl, cut = p["pinyin"].split(), dict(INNER.get(p["id"], {}))
        if not any(c.isdigit() for c in p["text"]):
            n = 0
            for i, c in enumerate(p["text"][:-1]):
                if "\u4e00" <= c <= "\u9fff":
                    n += 0 if c == "儿" else 1
                else:
                    cut[n] = {"，": ",", "！": "!", "。": "."}[c]
        parts = []
        for i, s in enumerate(syl):
            parts += ([cut[i]] if i in cut else []) + [s]
        t = time.perf_counter()
        x, b = k.say(parts + [{"！": "!", "？": "?", "。": "."}[p["text"][-1]]], v, 1.0)
        sf.write(d / f"{p['id']}.wav", x, 24000, subtype="PCM_16")
        rows.append({"voice": v, "id": p["id"], "gen_s": round(time.perf_counter() - t, 3)})
(DATA / "probes/tts/kokoro-pinyin/result.json").write_text(json.dumps({"summary": {"engine": "kokoro-pinyin", "note": "скорость и память как у kokoro"}, "rows": rows}), encoding="utf-8")
print("готово", len(rows))
