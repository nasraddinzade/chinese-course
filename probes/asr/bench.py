"""Проба 0.2 без участия человека: точность и скорость на звуке с известным текстом. Замер идёт в одиночестве.

Наборы: чистая речь (Kokoro по пиньиню, 2 голоса), та же с шумом, и фразы с нарочно неверным чтением одного слога.
Последний набор отвечает на главный вопрос для shadowing: модель слышит ошибку или исправляет её по смыслу?
Голос начинающего это не заменяет: для него страница /asr/.
"""
import json
import sys
import time
from pathlib import Path

HERE = Path(__file__).parent
sys.path[:0] = [str(HERE.parent / "common"), str(HERE.parent / "tones")]
sys.stdout.reconfigure(encoding="utf-8")
import numpy as np
import psutil
import soundfile as sf
from asr import DATA, M, FunAsrNano, SenseVoice, ToneZipformer, Zipformer
from pinyin import align, hanzi_to_syls, same_base
from tonelib import to_mono16

rng = np.random.default_rng(2)
PHR = json.loads((HERE.parent / "common/phrases.json").read_text(encoding="utf-8"))["phrases"]


class Vosk:
    name, title = "vosk", "Vosk small-cn 0.22 (та же модель, что в браузере)"

    def __init__(self):
        import vosk

        vosk.SetLogLevel(-1)
        self.v, self.m = vosk, vosk.Model(str(M / "vosk-cn" / "vosk-model-small-cn-0.22"))

    def __call__(self, x):
        r = self.v.KaldiRecognizer(self.m, 16000)
        r.AcceptWaveform((np.clip(np.concatenate([x, np.zeros(8000, np.float32)]), -1, 1) * 32767).astype(np.int16).tobytes())
        return json.loads(r.FinalResult())["text"].replace(" ", "")


def clip(voice, pid):
    x, sr = sf.read(DATA / "probes/tts/kokoro-pinyin" / voice / f"{pid}.wav")
    return to_mono16(x, sr).astype(np.float32)


def wrong_clips():
    """Неверный звук (не тон) в одном слоге: так ошибается ученик."""
    f = DATA / "probes" / "asr" / "wrong.npy"
    if f.exists():
        return list(np.load(f, allow_pickle=True))
    from kokoro_zh import Kokoro

    swap = {"zh": "z", "ch": "c", "sh": "s", "x": "s", "q": "c", "j": "z", "h": "g", "t": "d", "p": "b", "k": "g"}
    k, out = Kokoro(6), []
    for v in ("zf_001", "zm_010"):
        for p in PHR:
            syl = p["pinyin"].split()
            for i, s in enumerate(syl):
                a = next((c for c in ("zh", "ch", "sh") if s.startswith(c)), s[0])
                if a in ("t", "p", "k", "h") and s[:-1] not in ("ting", "ping"):  # придыхание: главная трудность русскоговорящих
                    bad = swap[a] + s[len(a):]
                    x, _ = k.say(syl[:i] + [bad] + syl[i + 1:] + ["."], v)
                    out.append({"id": p["id"], "i": i, "good": s, "bad": bad, "x": to_mono16(x, 24000).astype(np.float32)})
                    break
    f.parent.mkdir(exist_ok=True)
    np.save(f, np.array(out, dtype=object), allow_pickle=True)
    return out


bad = wrong_clips()
clean = [(p, clip(v, p["id"])) for v in ("zf_001", "zm_010") for p in PHR]
noisy = [(p, x + rng.normal(0, np.sqrt(np.mean(x**2)) * 10 ** (-10 / 20), len(x)).astype(np.float32)) for p, x in clean]
res, by_id = {}, {p["id"]: p for p in PHR}
only = sys.argv[1:] or ["vosk", "sensevoice", "zipformer", "funasr-nano", "pinyin"]
for cls in (Vosk, SenseVoice, Zipformer, FunAsrNano, ToneZipformer):
    if cls.name not in only:
        continue
    rss = psutil.Process().memory_info().rss
    t0 = time.perf_counter()
    m = cls()
    m(clean[0][1])
    load, mem = time.perf_counter() - t0, (psutil.Process().memory_info().rss - rss) / 2**20
    r = {"title": cls.title, "load_s": round(load, 1), "ram_mb": round(mem)}
    sy = (lambda h: h) if cls is ToneZipformer else hanzi_to_syls
    for name, data in (("clean", clean), ("noise10", noisy)):
        n = err = 0
        ms = []
        for p, x in data:
            t = time.perf_counter()
            h = m(x)
            ms.append((time.perf_counter() - t) * 1000)
            ref = p["pinyin"].split()
            h = sy(h)
            n += len(ref)
            err += sum(1 for i, j in align(ref, h, same_base) if i is None or j is None or same_base(ref[i], h[j]) > 0)
        r[name] = {"syllable_error": round(err / n, 4), "ms_median": round(float(np.median(ms))), "ms_max": round(max(ms))}
    r["rtf"] = round(r["clean"]["ms_median"] / 1000 / float(np.median([len(x) / 16000 for _, x in clean])), 3)
    seen = 0
    for b in bad:
        ref = by_id[b["id"]]["pinyin"].split()
        h = sy(m(b["x"]))
        got = next((h[j] for i, j in align(ref, h, same_base) if i == b["i"] and j is not None), None)
        seen += got is None or same_base(ref[b["i"]], got) > 0
    r["noticed_wrong"] = {"n": len(bad), "noticed": round(seen / len(bad), 3)}
    res[cls.name] = r
    print(json.dumps({cls.name: r}, ensure_ascii=False), flush=True)
b = psutil.sensors_battery()
(DATA / "probes" / "asr" / "bench.json").write_text(json.dumps({"power": {"plugged": b.power_plugged, "percent": b.percent} if b else None, "models": res}, ensure_ascii=False, indent=1), encoding="utf-8")
