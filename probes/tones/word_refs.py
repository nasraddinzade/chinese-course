"""Слова из human/words.json голосом Kokoro с точными границами слогов. python word_refs.py <часть> <частей>"""
import json
import sys
from pathlib import Path

sys.path[:0] = [str(Path(__file__).parents[1] / "common"), str(Path(__file__).parent)]
import numpy as np
from kokoro_zh import DATA, Kokoro
from tonelib import to_mono16

part, parts = int(sys.argv[1]), int(sys.argv[2])
D = DATA / "probes" / "tones"
k, out = Kokoro(3), []
for w in json.loads((D / "human/words.json").read_text(encoding="utf-8"))[part::parts]:
    x, b = k.say(w["syl"] + ["."], "zf_001", 1.0)
    out.append({**w, "ref": to_mono16(x, 24000).astype(np.float32), "bounds": b})
np.save(D / f"wordref{part}.npy", np.array(out, dtype=object), allow_pickle=True)
print("готово", part, len(out))
