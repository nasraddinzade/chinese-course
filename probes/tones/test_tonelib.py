"""Контрольные примеры анализа тонов. python test_tonelib.py"""
import json
import sys
from pathlib import Path

sys.path[:0] = [str(Path(__file__).parents[1] / "common"), str(Path(__file__).parent)]
sys.stdout.reconfigure(encoding="utf-8")
import numpy as np
import soundfile as sf
from asr import DATA
from tonelib import contour, pitch, speaker_stats, to_mono16, transfer_bounds, trim

sr = 16000
t = np.arange(int(sr * 0.5)) / sr
tone = lambda f: np.sin(2 * np.pi * np.cumsum(np.broadcast_to(f, t.shape)) / sr) * 0.3 + np.sin(4 * np.pi * np.cumsum(np.broadcast_to(f, t.shape)) / sr) * 0.1
v = pitch(tone(200.0))[1]
assert abs(np.median(v[v > 0]) - 200) < 2, "чистый тон 200 Гц"
up, down = (contour(*pitch(tone(f)), {"mid": 12 * np.log2(160), "range": 12}) for f in (np.linspace(120, 220, len(t)), np.linspace(220, 120, len(t))))
assert up[-1] > up[0] + 0.5 and down[0] > down[-1] + 0.5, "подъём и спад"
assert len(pitch(np.zeros(sr))[1][pitch(np.zeros(sr))[1] > 0]) == 0, "тишина не имеет высоты"
idx = json.loads((DATA / "probes/ref/index.json").read_text(encoding="utf-8"))
worst = 0
for key in ("w11", "w22", "w33", "w42", "w44"):  # одна и та же запись, только обрезана тишина: границы обязаны совпасть
    r = idx[key]
    x, s = sf.read(DATA / "probes/ref" / r["file"])
    x = to_mono16(x, s)
    y = trim(x)
    off = (y.__array_interface__["data"][0] - x.__array_interface__["data"][0]) / x.itemsize / sr  # y — срез x, сдвиг известен точно
    got = transfer_bounds(x, y, r["bounds"])
    want = [b - off for pair in r["bounds"] for b in pair]
    flat = [b for pair in got for b in pair]
    # Последняя граница Kokoro захватывает тишину после слова, а в обрезанной записи её нет: там сверяем с концом записи.
    want[-1] = min(want[-1], len(y) / sr)
    assert abs(want[-1] - flat[-1]) < 0.12, f"{key}: конец слова разошёлся"
    worst = max(worst, *(abs(a - b) for a, b in zip(want[:-1], flat[:-1])))
assert worst < 0.06, f"границы одинаковых записей разошлись на {worst * 1000:.0f} мс"
print("ok, худшее расхождение границ", round(worst * 1000), "мс")
