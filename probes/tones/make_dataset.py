"""Слоги и пары с заведомо известными тонами на многих голосах. python make_dataset.py <часть> <частей>

Части независимы и считаются параллельно. Голоса с train=False в обучении не участвуют никогда.
"""
import sys
import time
from pathlib import Path

sys.path[:0] = [str(Path(__file__).parents[1] / "common"), str(Path(__file__).parent)]
import numpy as np
from kokoro_zh import DATA, Kokoro
from tonelib import to_mono16

part, parts = int(sys.argv[1]), int(sys.argv[2])
k = Kokoro(threads=2)
fem, mal = ([v for v in k.voices() if v.startswith(p)] for p in ("zf", "zm"))
train = fem[::7][:8] + mal[::5][:8]
test = [v for v in fem[3::9] if v not in train][:4] + [v for v in mal[2::9] if v not in train][:4]
SINGLE = ["ma", "yi", "da", "fei", "tang", "shi", "guo", "hao"]
PAIR = [("ma", "fan"), ("shui", "guo")]
items = [[s + str(t)] for s in SINGLE for t in (1, 2, 3, 4)]
items += [[a + str(x), b + str(y)] for a, b in PAIR for x in (1, 2, 3, 4) for y in (1, 2, 3, 4, 5) if (x, y) != (3, 3)]
out, t0 = [], time.time()
todo = [v for pair in zip(train[:8], train[8:]) for v in pair] + test
for v in todo[part::parts]:
    for it in items:
        x, b = k.say(it, v)
        out.append({"voice": v, "train": v in train, "syl": it, "bounds": b, "x": (np.clip(to_mono16(x, 24000), -1, 1) * 32767).astype(np.int16)})
    print(part, v, v in train, f"{time.time() - t0:.0f}s", flush=True)
d = DATA / "probes" / "tones"
d.mkdir(parents=True, exist_ok=True)
np.save(d / f"part{part}.npy", np.array(out, dtype=object), allow_pickle=True)
print("готово", part, len(out))
