"""Озвучка: задания JSON-строками на вход, готовые файлы и сверка на выход. Запускает packs/zh/build/voice.mjs."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
sys.stdin.reconfigure(encoding="utf-8")
sys.stdout.reconfigure(encoding="utf-8")
import numpy as np
import soundfile as sf
from asr import SenseVoice, ToneZipformer
from kokoro_zh import Kokoro
from pinyin import align, hanzi_to_syls, same_base
from tonelib import pitch, to_mono16, transfer_bounds, trim

SR = 24000


def level(x):
    """Одинаковая громкость речи во всех файлах."""
    loud = x[np.abs(x) > 0.01]
    return np.clip(x * 0.09 / max(1e-4, np.sqrt(np.mean(loud**2)) if len(loud) else 1), -0.98, 0.98)


def main():
    kokoro, sense, tones = Kokoro(4), SenseVoice(3), ToneZipformer(2)
    print(json.dumps({"ready": True}), flush=True)

    def listen(y, ref):
        """Какие слоги не услышала ни одна из двух моделей."""
        y = y.astype(np.float32)
        text, heard = sense(y), tones(y)
        miss = lambda q: {i for i, j in align(ref, q, same_base) if i is not None and (j is None or same_base(ref[i], q[j]) > 0)}
        a, b = miss(hanzi_to_syls(text)), miss(heard)
        return text, sorted(a & b), len(a), heard

    def sentences(parts, voice, speed):
        """Каждое предложение отдельно: на стыке «！我» голос иногда съедает начало слога."""
        chunks, cur = [], []
        for p in parts:
            cur.append(p)
            if isinstance(p, str) and p in ".!?":
                chunks.append(cur)
                cur = []
        chunks += [cur] if cur else []
        audio, bounds, at = [], [], 0.0
        for c in chunks:
            x, b = kokoro.say(c, voice, speed)
            audio.append(x)
            bounds += [(s + at, e + at) for s, e in b]
            at += len(x) / SR
        return np.concatenate(audio), bounds

    for raw in sys.stdin:
        if not raw.strip():
            continue
        q = json.loads(raw)
        try:
            ref = [p for p in q["parts"] if isinstance(p, str) and p[-1:].isdigit()]
            names = [p["latin"] if isinstance(p, dict) else p for p in q["parts"] if isinstance(p, dict) or p[-1:].isdigit()]
            voice, x, human, rough = q["voice"], None, False, False
            if q.get("human"):
                h, sr = sf.read(q["human"], dtype="float64")
                y = trim(to_mono16(h, sr))
                text, miss, _, heard = listen(y, ref)
                # Чужое чтение того же иероглифа (得 dé вместо de) или обрезанная запись нам не годятся. Слоги тренажёра одиночные, модели на них слабы: верим записи.
                if not miss or q["kind"] in ("syllable", "drill"):
                    human = True
                    x = trim(np.asarray(h if h.ndim == 1 else h.mean(1)), sr)
                    if sr != SR:
                        import parselmouth
                        x = parselmouth.Sound(x, sr).resample(SR, 50).values[0]
                    y = to_mono16(x, SR)
                    if len(names) == 1:
                        bounds = [(0.0, len(y) / 16000)]
                    elif not q.get("split"):  # слово только слушают: точные границы не нужны
                        n, rough = len(names), True
                        bounds = [(i * len(y) / 16000 / n, (i + 1) * len(y) / 16000 / n) for i in range(n)]
                    else:
                        k, kb = kokoro.say(q["parts"], "zf_001")
                        bounds = transfer_bounds(to_mono16(k, SR), y, kb)
            if x is None:
                voice = "zf_001" if q["voice"] in ("yue", "chen") else q["voice"]
                parts = q["parts"] if isinstance(q["parts"][-1], str) and q["parts"][-1] in ".!?" else q["parts"] + ["."]
                best = None
                # Первый вариант обычный. Остальные нужны, только если какой-то слог не услышала ни одна модель.
                for make in (lambda: kokoro.say(parts, voice), lambda: sentences(parts, voice, 1.0), lambda: kokoro.say(parts, voice, 1.08), lambda: sentences(parts, voice, 1.08)):
                    x, bounds = make()
                    y = to_mono16(x, SR)
                    text, miss, _, heard = listen(y, ref)
                    if best is None or len(miss) < len(best[4]):
                        best = (x, bounds, y, text, miss, heard)
                    if not miss:
                        break
                x, bounds, y, text, miss, heard = best
            sf.write(q["out"], level(x).astype(np.float32), SR, format="MP3")
            f = pitch(y)[1]
            st = 12 * np.log2(f[f > 0]) if (f > 0).sum() > 8 else None
            clip = {"file": Path(q["out"]).name, "voice": voice, "text": q["text"], "syl": names, "bounds": [[round(a, 3), round(b, 3)] for a, b in bounds], "seconds": round(len(x) / SR, 2),
                    "human": human, "rough": rough, "tried": True, "heard": text, "tones": " ".join(heard), "miss": [ref[i] for i in miss], "semis": None if st is None else [round(float(v), 2) for v in np.percentile(st, [10, 90])]}
            print(json.dumps({"key": q["key"], "clip": clip}, ensure_ascii=False), flush=True)
        except Exception as e:
            print(json.dumps({"key": q["key"], "error": f"{q['text']}: {type(e).__name__}: {e}"[:300]}, ensure_ascii=False), flush=True)


main()
