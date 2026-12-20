"""Записи ученика заново: распознавание до и после очистки звука. Контроль — диктор: ему очистка не должна вредить."""
import json
import sys
from pathlib import Path

HERE = Path(__file__).parent
sys.path[:0] = [str(HERE.parent / "common"), str(HERE.parent / "tones")]
import numpy as np
import soundfile as sf
from asr import DATA, M, SenseVoice, ToneZipformer, Zipformer
from pinyin import align, hanzi_to_syls, same_base
from tonelib import clean, speech_span, to_mono16

import vosk

vosk.SetLogLevel(-1)
vm = vosk.Model(str(M / "vosk-cn/vosk-model-small-cn-0.22"))


def run_vosk(x):
    r = vosk.KaldiRecognizer(vm, 16000)
    r.AcceptWaveform((np.clip(np.concatenate([x, np.zeros(8000, np.float32)]), -1, 1) * 32767).astype(np.int16).tobytes())
    return json.loads(r.FinalResult())["text"].replace(" ", "")


R = DATA / "probes/recordings"
log = [r for r in json.loads((R / "log.json").read_text(encoding="utf-8")) if r["cmd"] == "asr"]
last = {r["item"]: i for i, r in enumerate(log)}
me = [(r["item"], r["pinyin"].split(), sf.read(R / r["file"])[0], last[r["item"]] == i) for i, r in enumerate(log)]
idx = json.loads((DATA / "probes/ref/index.json").read_text(encoding="utf-8"))
spk = []
for k, r in idx.items():
    if k.startswith("p"):
        x, s = sf.read(DATA / "probes/ref" / r["file"])
        spk.append((k, r["syl"], to_mono16(x, s), True))


def cut(x):
    y = clean(x)
    a, b = speech_span(y)
    return y[int(max(0, a - 0.15) * 16000) : int((b + 0.15) * 16000)]


models = {"SenseVoice": SenseVoice(), "Zipformer": Zipformer(), "Пиньинь": ToneZipformer(), "Vosk": run_vosk}
out = []
FAST = "--fast" in sys.argv  # только итоговая обработка, без сравнения способов
for who, data in (("ученик", me), ("диктор", spk)):
    for way, f in (("как записано", lambda x: x), ("очистка", clean), ("очистка+обрезка", cut))[2 if FAST else 0 :]:
        au = [f(x).astype(np.float32) for _, _, x, _ in data]
        for name, m in models.items():
            n = ok = empty = ln = lok = 0
            for (k, ref, _, is_last), x in zip(data, au):
                h = m(x)
                g = h if name == "Пиньинь" else hanzi_to_syls(h)
                c = sum(1 for i, j in align(ref, g, same_base) if i is not None and j is not None and same_base(ref[i], g[j]) == 0)
                n, ok, empty = n + len(ref), ok + c, empty + (not g)
                if is_last:
                    ln, lok = ln + len(ref), lok + c
                if way == "очистка+обрезка" and who == "ученик":
                    out.append({"item": k, "model": name, "heard": h, "ok": c, "n": len(ref), "last": is_last})
            print(f"{who} {way:17}{name:11} верных слогов {100 * ok / n:3.0f} %, последняя попытка {100 * lok / ln:3.0f} %, пусто {empty}/{len(data)}", flush=True)
(DATA / "probes/recordings/reprocessed.json").write_text(json.dumps(out, ensure_ascii=False), encoding="utf-8")
