"""Проверка установки: сказать фразу голосом Kokoro и услышать её обеими моделями. Печатает JSON-строку.

python selfcheck.py            — проверка
python selfcheck.py unpack A D — распаковать архив A в папку D (tar.bz2 понимает не каждая система)
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
sys.stdout.reconfigure(encoding="utf-8")
if sys.argv[1:2] == ["unpack"]:
    import tarfile

    with tarfile.open(sys.argv[2]) as t:
        t.extractall(sys.argv[3], filter="data")
    sys.exit()

import numpy as np
from asr import SenseVoice, ToneZipformer
from kokoro_zh import Kokoro
from pinyin import align, hanzi_to_syls, same_base
from tonelib import pitch, to_mono16

ref = ["wo3", "shi4", "zhong1", "guo2", "ren2"]
x, bounds = Kokoro(4).say([*ref, "."], "zf_001")
y = to_mono16(x, 24000)
text, tones = SenseVoice(4)(y.astype(np.float32)), ToneZipformer(2)(y.astype(np.float32))
hit = lambda got: sum(1 for i, j in align(ref, got, same_base) if i is not None and j is not None and same_base(ref[i], got[j]) == 0)
a, b, voiced = hit(hanzi_to_syls(text)), hit(tones), int((pitch(y)[1] > 0).sum())
print(json.dumps({"ok": a >= 4 and b >= 4 and voiced > 30 and len(bounds) == 5, "heard": text, "tones": " ".join(tones)}, ensure_ascii=False))
