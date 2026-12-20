"""Точность границы между слогами при переносе на ДРУГОЙ голос. Истина — длительности Kokoro, 24 голоса."""
import importlib.util
import sys
from pathlib import Path

sys.path[:0] = [str(Path(__file__).parents[1] / "common"), str(Path(__file__).parent)]
import numpy as np
from asr import DATA
from kokoro_zh import LAG

items = [i for p in sorted((DATA / "probes/tones").glob("part*.npy")) for i in np.load(p, allow_pickle=True) if len(i["syl"]) == 2]
fix = lambda i: [(max(0.0, a - LAG), b - LAG) for a, b in i["bounds"]]
ref = {" ".join(i["syl"]): i for i in items if i["voice"] == "zf_001"}
todo = [i for i in items if i["voice"] != "zf_001"][::3]
for f in sys.argv[1:]:
    spec = importlib.util.spec_from_file_location("m", f)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    e = []
    for i in todo:
        r = ref[" ".join(i["syl"])]
        got = m.transfer_bounds(r["x"] / 32767, i["x"] / 32767, fix(r))
        e.append(abs(got[1][0] - fix(i)[1][0]) * 1000)
    e = np.array(e)
    print(f"{Path(f).name:18} стык слогов: медиана {np.median(e):.0f} мс, 90 % до {np.percentile(e, 90):.0f} мс, хуже 80 мс {100 * (e > 80).mean():.0f} %  (n={len(e)})")
