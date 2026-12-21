"""Разбор голоса ученика. Живёт всё время работы приложения: JSON-строка на вход, JSON-строка на выход.

{"id", "path", "ref": {key, path, syl, bounds, stats}, "history": [пути прошлых записей]} →
{"accept", "heard", "syls": [...], кривые}  или  {"error": "понятная причина"}

Правило оценки: «неверный тон» только если согласны оба судьи (высота и модель с тонами) и голос уже знаком.
Во всех остальных случаях «не уверен». За тон ничего не снимается: accept зависит только от того, поняли ли слова.
"""
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
sys.stdin.reconfigure(encoding="utf-8")
sys.stdout.reconfigure(encoding="utf-8")
import numpy as np
import soundfile as sf
from asr import DATA, SenseVoice, ToneZipformer
from pinyin import align, hanzi_to_syls, same_base
from tonelib import ToneJudge, clean, contour, pitch, speaker_stats, speech_span, syllable_features, to_mono16, transfer_bounds, voiced_seconds, voiced_span

LIMIT = {"single": 0.0001, "word": 0.0}  # пороги из замеров на живых записях (probes/tones/summary.json)
ENOUGH = 0.6  # новичка поняли, если услышано не меньше этой доли слогов
judge = ToneJudge(json.loads((Path(__file__).parent / "judge.json").read_text(encoding="utf-8")))
refs, voices = {}, {}


def load(path):
    x, sr = sf.read(path, dtype="float64")
    return to_mono16(x, sr)


def cut(x):
    a, b = speech_span(x)
    return x[int(max(0, a - 0.15) * 16000) : int((b + 0.15) * 16000)]


def reference(r):
    if r["key"] not in refs:
        x = load(r["path"])
        t, f = pitch(x)
        refs[r["key"]] = (x, t, f, r.get("stats") or speaker_stats([f]))
    return refs[r["key"]]


def my_voice(paths):
    """Середина и размах голоса ученика. Каждая запись считается один раз."""
    for p in paths:
        if p not in voices:
            try:
                voices[p] = pitch(cut(clean(load(p))))[1]
            except Exception:
                voices[p] = np.zeros(0)
    good = [voices[p] for p in paths if (voices[p] > 0).sum() > 8]
    return speaker_stats(good), len(good)


def analyse(q, sense, tones):
    try:
        x = load(q["path"])
    except sf.LibsndfileError:
        return {"error": "Запись не читается. Попробуйте ещё раз."}
    if len(x) < 16000 * 0.15:
        return {"error": "Запись слишком короткая: нажмите запись, скажите фразу и только потом остановите."}
    if np.abs(x).max() < 0.01:  # на тишине модели придумывают слова, поэтому их не спрашиваем
        return {"error": "Почти тишина. Проверьте, тот ли микрофон выбран, и скажите громче."}
    x = cut(clean(x))
    t, f = pitch(x)
    if (f > 0).sum() < 8:
        return {"error": "Голоса не слышно. Скажите чуть громче и ближе к микрофону."}
    r = q["ref"]
    rx, rt, rf, rs = reference(r)
    want, n = r["syl"], len(r["syl"])
    spoken = [k for k, s in enumerate(want) if s[-1:].isdigit()]  # латинские слова по слогам не судим
    base = [want[k] for k in spoken]
    y = x.astype(np.float32)
    text, heard = sense(y), tones(y)
    got = hanzi_to_syls(text)
    ok_text = {i for i, j in align(base, got, same_base) if i is not None and j is not None and same_base(base[i], got[j]) == 0}
    pairs = {i: j for i, j in align(base, heard, same_base) if i is not None and j is not None}
    ok_tone = {i for i, j in pairs.items() if same_base(base[i], heard[j]) == 0}
    past = q.get("history")
    if past is not None and len(past) < 12:  # в приложении записей ещё мало: голос уже знаком по пробам
        past = past + [str(p) for p in sorted((DATA / "probes" / "recordings").glob("s-*/*.wav"))[-30:]]
    me, count = my_voice(past or [])
    st = me or speaker_stats([f])
    if st is None:
        return {"error": "Слишком мало голоса, чтобы разобрать. Скажите фразу целиком."}
    spans = [(0.0, len(x) / 16000)] if n == 1 else transfer_bounds(rx, x, r["bounds"])
    curves, secs = [contour(t, f, st, a, b) for a, b in spans], [voiced_seconds(t, f, a, b) for a, b in spans]
    syls = []
    for i, k in enumerate(spoken):
        a, b = spans[k]
        s, w = want[k], int(want[k][-1])
        item = {"syl": s, "want": w, "span": [round(a, 3), round(b, 3)], "ok": i in ok_text or i in ok_tone, "verdict": "unsure"}
        second = int(heard[pairs[i]][-1]) if i in ok_tone else None
        if curves[k] is not None:
            one = n == 1
            p = judge.proba(syllable_features(curves, secs, k), "single" if one else "first" if k == 0 else "last" if k == n - 1 else "first", (5, 1, 4) if w == 5 else (1, 2, 3, 4))
            best = max(p, key=p.get)
            by_pitch = p.get(w, 0) < LIMIT["single" if one else "word"]
            next3 = i + 1 < len(base) and base[i + 1][-1] == "3"
            against = second is not None and second != w and w != 5 and not (w == 2 and second == 3 and next3)
            item["heard"] = second if against else best
            if one:
                item["verdict"] = "wrong" if by_pitch and against and count >= 4 else "unsure" if by_pitch else "ok"
            else:  # в словах тон лучше слышит вторая модель, высота только подтверждает
                item["verdict"] = "ok" if second == w or w == 5 or (second is not None and not against) else "wrong" if against and best != w and count >= 4 else "unsure"
        syls.append(item)
    single = len(syls) == 1  # один слог модели слов узнают плохо, а нужен там тон: судим только мелодию
    if single:
        syls[0]["ok"] = True
    share = sum(s["ok"] for s in syls) / max(1, len(syls))

    def line(tt, ff, s, sp):
        out = []
        for a, b in sp:
            g = voiced_span(tt, ff, a, b)
            if g is not None:
                out += [[round(float(tt[k]), 3), round(float((12 * np.log2(ff[k]) - s["mid"]) / s["range"]), 3)] for k in g]
        return out

    return {"accept": syls[0]["verdict"] != "wrong" if single else bool(share >= ENOUGH), "single": single, "share": round(share, 2), "heard": text, "syls": syls, "calibrated": count >= 4, "recordings": count,
            "me_line": line(t, f, st, spans), "ref_line": line(rt, rf, rs, r["bounds"]), "me_spans": [[round(a, 3), round(b, 3)] for a, b in spans], "ref_spans": r["bounds"], "all": want,
            "me_len": round(len(x) / 16000, 3), "ref_len": round(len(rx) / 16000, 3)}


def main():
    t0 = time.perf_counter()
    sense, tones = SenseVoice(3), ToneZipformer(2)
    silence = np.zeros(16000, dtype=np.float32)
    sense(silence), tones(silence)
    print(json.dumps({"ready": True, "seconds": round(time.perf_counter() - t0, 1)}), flush=True)
    for raw in sys.stdin:
        if not raw.strip():
            continue
        q = json.loads(raw)
        t = time.perf_counter()
        try:
            res = analyse(q, sense, tones)
        except Exception as e:
            res = {"error": f"Разбор не удался: {type(e).__name__}: {e}"[:300]}
        print(json.dumps({"id": q["id"], "ms": round((time.perf_counter() - t) * 1000), **res}, ensure_ascii=False), flush=True)


main()
