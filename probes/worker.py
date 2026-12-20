"""Долгоживущий процесс анализа для страниц проб: JSON-строка на вход, JSON-строка на выход.

Команды: asr (все серверные распознаватели по очереди), tone (контур и оценка тонов), stats (голос ученика).
Модели загружаются один раз; время загрузки в задержку не входит.
"""

import json
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE / "common"), str(HERE / "tones")]
sys.stdin.reconfigure(encoding="utf-8")
sys.stdout.reconfigure(encoding="utf-8")

import numpy as np  # noqa: E402
import soundfile as sf  # noqa: E402
from asr import DATA, SenseVoice, ToneZipformer, Zipformer  # noqa: E402
from pinyin import align, hanzi_to_syls, same_base  # noqa: E402
from tonelib import ToneJudge, clean, contour, distance, pitch, speaker_stats, speech_span, syllable_features, to_mono16, transfer_bounds, voiced_seconds, voiced_span  # noqa: E402

REC = DATA / "probes" / "recordings"
REF = DATA / "probes" / "ref"
models, failed = {}, {}
judge = None
ref_index = {}
ref_f0 = {}


def load(path):
    x, sr = sf.read(path, dtype="float64")
    return to_mono16(x, sr)


def warm():
    silence = np.zeros(16000, dtype=np.float32)
    for cls in (SenseVoice, Zipformer, ToneZipformer):
        try:
            m = cls()
            m(silence)
            models[cls.name] = m
        except Exception as e:  # страница покажет, какой модели нет, а не упадёт целиком
            failed[cls.name] = repr(e)[:200]


def ref(key):
    if not ref_index:
        ref_index.update(json.loads((REF / "index.json").read_text(encoding="utf-8")))
    r = ref_index[key]
    if key not in ref_f0:
        x = load(REF / r["file"])
        ref_f0[key] = (x, *pitch(x))
    return r, ref_f0[key]


def read_voice(path):
    """Запись или понятная причина, почему её нельзя разбирать. На тишине модели придумывают слова, поэтому их не спрашиваем."""
    try:
        x = load(path)
    except sf.LibsndfileError:
        return None, "Запись не читается. Попробуйте ещё раз."
    if len(x) < 16000 * 0.15:
        return None, "Запись слишком короткая."
    if np.abs(x).max() < 0.01:
        return None, "Почти тишина: проверьте микрофон и скажите громче."
    return clean(x), None


def cut(x):
    """Только речь, с запасом 150 мс по краям."""
    a, b = speech_span(x)
    return x[int(max(0, a - 0.15) * 16000) : int((b + 0.15) * 16000)]


def do_asr(q):
    x, bad = read_voice(q["path"])
    if bad:
        return {"error": bad}
    x = cut(x).astype(np.float32)
    want = [s for s in q["pinyin"].split()]
    out = []
    for name in ("pinyin", "sensevoice", "zipformer"):
        if name not in models:
            out.append({"id": name, "error": failed.get(name, "не загружена")})
            continue
        t = time.perf_counter()
        text = models[name](x)
        out.append({"id": name, "title": models[name].title, "text": text, "ms": round((time.perf_counter() - t) * 1000)})
    out.append({"id": "vosk", "text": q.get("vosk", "")})
    for o in out:
        if "error" not in o:
            got = o["text"] if o["id"] == "pinyin" else hanzi_to_syls(o["text"])
            o["ok"] = [False] * len(want)
            for i, j in align(want, got, same_base):
                if i is not None and j is not None and same_base(want[i], got[j]) == 0:
                    o["ok"][i] = True
            o["extra"] = max(0, len(got) - len(want))
    return {"seconds": round(len(x) / 16000, 2), "results": out}


def speaker(session):
    """Середина и размах голоса ученика по всем его записям тонов."""
    f0 = []
    for p in sorted((REC / session).glob("*.wav"))[-60:]:
        f0.append(pitch(cut(clean(load(p))))[1])
    s = speaker_stats(f0)
    return s, len(f0)


def where(i, n):
    return "single" if n == 1 else "first" if i == 0 else "last" if i == n - 1 else "first"


def do_tone(q):
    global judge
    if judge is None:
        judge = ToneJudge(json.loads((DATA / "probes" / "tones" / "judge.json").read_text(encoding="utf-8")))
    thr = json.loads((DATA / "probes" / "tones" / "summary.json").read_text(encoding="utf-8"))["thresholds"]
    r, (rx, rt, rf) = ref(q["ref"])
    x, bad = read_voice(q["path"])
    if bad:
        return {"error": bad}
    x = cut(x)
    t, f = pitch(x)
    if (f > 0).sum() < 8:
        return {"error": "Голос не найден: скажите чуть громче и ближе к микрофону."}
    me, n = speaker(q["session"]) if q.get("session") else (None, 0)
    st = me or speaker_stats([f])
    if st is None:
        return {"error": "Слишком мало голоса для анализа."}
    rs = r["stats"]
    n_syl = len(r["syl"])
    if n_syl == 1:
        spans = [(0.0, len(x) / 16000)]
    else:
        spans = transfer_bounds(rx, x, r["bounds"])
    limit = thr["single" if n_syl == 1 else "word"]
    heard = models["pinyin"](x.astype(np.float32)) if "pinyin" in models else []
    second = [int(s[-1]) for s in heard] if len(heard) == n_syl else [None] * n_syl  # второй судья: слушает звук, а не высоту
    curves, secs = [contour(t, f, st, a, b) for a, b in spans], [voiced_seconds(t, f, a, b) for a, b in spans]
    syls = []
    for i, (s, (a, b)) in enumerate(zip(r["syl"], spans)):
        c = curves[i]
        rc = contour(rt, rf, rs, *r["bounds"][i])
        item = {"syl": s, "span": [round(a, 3), round(b, 3)], "want": int(s[-1])}
        if c is None or rc is None:
            item["error"] = "слог не расслышан"
        else:
            want = item["want"]
            p = judge.proba(syllable_features(curves, secs, i), where(i, n_syl), (5, 1, 4) if want == 5 else (1, 2, 3, 4))
            best = max(p, key=p.get)
            item.update(heard=best, p=round(p.get(item["want"], 0), 3), proba={str(k): round(v, 3) for k, v in p.items()}, dist=round(distance(c, rc), 3),
                        me=[round(float(v), 3) for v in c], ref=[round(float(v), 3) for v in rc])
            item["second"] = second[i]
            # Замер (summary.json, transplant): в словах ошибку лучше слышит пиньинь-модель, в одиночных слогах — высота.
            # «Неверно» только когда согласны оба судьи и голос уже знаком: одиночный судья слишком часто ругает зря.
            sandhi = want == 2 and second[i] == 3 and i + 1 < n_syl and r["syl"][i + 1][-1] == "3"  # 你好 она пишет по словарю
            against = second[i] is not None and second[i] != want and want != 5 and not sandhi
            by_pitch = item["p"] < limit
            item["verdict"] = "wrong" if by_pitch and against and n >= 4 else "unsure" if by_pitch or (against and n_syl > 1) else "ok"
            if against and not by_pitch:
                item["heard"] = second[i]
        syls.append(item)

    def line(tt, ff, s, spans):
        """Только голосовая часть слогов: вне их Praat находит «высоту» в шипении и дыхании."""
        out = []
        for a, b in spans:
            g = voiced_span(tt, ff, a, b)
            if g is not None:
                out += [[round(float(tt[k]), 3), round(float((12 * np.log2(ff[k]) - s["mid"]) / s["range"]), 3)] for k in g]
        return out

    return {"syls": syls, "calibrated": n >= 4, "recordings": n, "me_line": line(t, f, st, spans), "ref_line": line(rt, rf, rs, r["bounds"]), "ref_bounds": r["bounds"],
            "me_len": round(len(x) / 16000, 3), "ref_len": round(len(rx) / 16000, 3)}


def main():
    t0 = time.perf_counter()
    if "--no-asr" not in sys.argv:
        warm()
    print(json.dumps({"ready": True, "models": list(models), "failed": failed, "load_s": round(time.perf_counter() - t0, 1)}, ensure_ascii=False), flush=True)
    for raw in sys.stdin:
        if not raw.strip():
            continue
        q = json.loads(raw)
        try:
            res = {"asr": do_asr, "tone": do_tone}[q["cmd"]](q)
        except Exception as e:
            res = {"error": f"{type(e).__name__}: {e}"[:300]}
        print(json.dumps({"id": q["id"], **res}, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    main()
