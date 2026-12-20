"""Почему Kokoro портит короткие слова и чем это лечить.

Два независимых судьи: SenseVoice (звуки) и пиньинь-модель (звуки и тоны). На живом дикторе они правы в 58 и 42 словах из 61.
"""
import json
import sys
from pathlib import Path

HERE = Path(__file__).parent
sys.path[:0] = [str(HERE.parent / "common"), str(HERE.parent / "tones")]
import numpy as np
from asr import SenseVoice, ToneZipformer
from kokoro_zh import DATA, Kokoro
from pinyin import align, hanzi_to_syls, same_base, tone
from tonelib import to_mono16

k, z, s = Kokoro(6), ToneZipformer(4), SenseVoice(4)
words = json.loads((DATA / "probes/tones/human/words.json").read_text(encoding="utf-8"))[::9][:40]
same = lambda a, b: len(a) == len(b) and all(same_base(p, q) == 0 for p, q in zip(a, b))
for v in ("zf_001", "zm_010"):
    for speed in (0.75, 0.9, 1.0, 1.1, 1.25):
        c = {"raw": [0] * 4, "cut": [0] * 4}
        for w in words:
            x, b = k.say(w["syl"] + ["."], v, speed)
            for name, y in (("raw", x), ("cut", x[int(max(0, b[0][0] - 0.02) * 24000) :])):
                y = to_mono16(y, 24000).astype(np.float32)
                h, g = z(y), hanzi_to_syls(s(y))
                c[name][0] += same(w["syl"], g)
                c[name][1] += same(w["syl"], h)
                c[name][2] += [tone(q) for q in h] == [tone(q) for q in w["syl"]]
                c[name][3] += any(i is None for i, j in align(w["syl"], g, same_base))
        for name, r in c.items():
            print(f"{v} темп {speed:<5}{'обрезка по границе' if name == 'cut' else 'как есть':20} SenseVoice звуки {r[0]}/40, пиньинь звуки {r[1]}/40, тоны {r[2]}/40, лишний слог {r[3]}/40", flush=True)
