"""Слепые образцы: одинаковая громкость и частота, имена файлов не выдают модель, порядок в каждой фразе свой.

python build_page.py движок/голос [движок/голос ...]   (первые 20 фраз достаточно, остальные тоже доступны)
"""
import hashlib
import json
import random
import sys
from pathlib import Path

HERE = Path(__file__).parent
sys.path[:0] = [str(HERE.parent / "common"), str(HERE.parent / "tones")]
sys.stdout.reconfigure(encoding="utf-8")
import numpy as np
import parselmouth
import soundfile as sf
from asr import DATA

OUT = DATA / "probes" / "tts"
B = OUT / "blind"
variants = sys.argv[1:]
phrases = json.loads((HERE.parent / "common/phrases.json").read_text(encoding="utf-8"))["phrases"]
votes = OUT / "votes.json"
if votes.exists() and json.loads(votes.read_text(encoding="utf-8")).get("votes"):
    sys.exit("Уже есть оценки: пересборка их обесценит. Сначала сотрите их на странице.")
B.mkdir(exist_ok=True)
for f in B.glob("*.wav"):
    f.unlink()
salt, key, man = random.SystemRandom().randbytes(8), {}, []
for p in phrases:
    clips = []
    for v in variants:
        x, sr = sf.read(OUT / v / f"{p['id']}.wav", dtype="float64")
        x = x.mean(axis=1) if x.ndim > 1 else x
        if sr != 24000:
            x = parselmouth.Sound(x, sr).resample(24000, 50).values[0]
        on = np.flatnonzero(np.abs(x) > np.abs(x).max() * 0.01)
        x = x[max(0, on[0] - 1200) : on[-1] + 2400]
        n = len(x) // 480
        e = np.sqrt((x[: n * 480].reshape(n, 480) ** 2).mean(1))
        x = x * 0.07 / np.sqrt((e[e > e.max() * 0.1] ** 2).mean())  # громкость только по речи, без пауз
        x = x / max(1.0, np.abs(x).max() / 0.98)
        h = hashlib.sha256(salt + f"{v}{p['id']}".encode()).hexdigest()[:16]
        sf.write(B / f"{h}.wav", x, 24000, subtype="PCM_16")
        key[h] = v
        clips.append(h)
    random.SystemRandom().shuffle(clips)
    man.append({k: p[k] for k in ("id", "text", "ru", "pinyin")} | {"clips": clips})
random.Random(3).shuffle(man)
(B / "manifest.json").write_text(json.dumps({"phrases": man}, ensure_ascii=False), encoding="utf-8")
(OUT / "key.json").write_text(json.dumps(key), encoding="utf-8")
print("фраз", len(man), "вариантов", len(variants))
