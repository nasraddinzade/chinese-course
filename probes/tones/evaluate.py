"""Проба 0.3, способ 1: контроль на слогах, где тон известен заранее.

Учим на 16 голосах Kokoro, проверяем на 8 других. Затем на других моделях озвучки (чужой синтез),
с шумом и с «плоским» голосом, который имитирует новичка: размах тона сжат.
Вопрос к методу один: отличает ли он верный тон от неверного, и сколько верных ругает зря.

Пишет judge.json (параметры судьи), summary.json (цифры и пороги) и web/examples.json (кривые для страницы).
"""

import json
import sys
from pathlib import Path

sys.path[:0] = [str(Path(__file__).parents[1] / "common"), str(Path(__file__).parent)]
sys.stdout.reconfigure(encoding="utf-8")
import numpy as np
import parselmouth
import soundfile as sf
from asr import DATA
from tonelib import ToneJudge, contour, distance, features, pitch, speaker_stats, to_mono16, transfer_bounds, trim

D = DATA / "probes" / "tones"
rng = np.random.default_rng(1)


def place(i, n):
    return "single" if n == 1 else "first" if i == 0 else "last"


def analyse(items, degrade=None):
    """items: [{voice, syl, bounds, x}] → по слогам: голос, слог, место, контур (голос нормируется по своим же записям)."""
    rows, by = [], {}
    for it in items:
        x = it["x"].astype(np.float64) / 32767 if it["x"].dtype == np.int16 else it["x"]
        if degrade:
            x = degrade(x)
        it = {**it, "wave": x, "pf": pitch(x)}
        by.setdefault(it["voice"], []).append(it)
    for v, its in by.items():
        st = speaker_stats([i["pf"][1] for i in its])
        for it in its:
            for i, (s, (a, b)) in enumerate(zip(it["syl"], it["bounds"])):
                c = contour(*it["pf"], st, a, b)
                rows.append({"voice": v, "train": it.get("train", False), "syl": s, "word": " ".join(it["syl"]), "i": i, "where": place(i, len(it["syl"])), "c": c})
    return rows


def matrix(judge, rows, label):
    """Главные цифры. Верный тон: судья слышит заявленный слог. Неверный: тот же звук, но заявлен другой тон."""
    res = {"n": 0, "lost": 0, "right": 0, "ok_p": [], "bad_p": [], "conf": {}}
    for r in rows:
        want = int(r["syl"][-1])
        if want == 5:
            continue
        if r["c"] is None:
            res["lost"] += 1
            continue
        p = judge.proba(features(r["c"]), r["where"])
        best = max(p, key=p.get)
        res["n"] += 1
        res["right"] += best == want
        res["conf"].setdefault(str(want), {}).setdefault(str(best), 0)
        res["conf"][str(want)][str(best)] += 1
        res["ok_p"].append(p[want])
        res["bad_p"] += [p[t] for t in (1, 2, 3, 4) if t != want and t in p]
    print(f"{label}: слогов {res['n']}, не расслышано {res['lost']}, тон угадан {100 * res['right'] / max(1, res['n']):.1f} %", res["conf"])
    return res


def rates(res, thr):
    ok, bad = np.array(res["ok_p"]), np.array(res["bad_p"])
    return {"n": res["n"], "lost": res["lost"], "accuracy": round(res["right"] / max(1, res["n"]), 4), "false_alarm": round(float((ok < thr).mean()), 4), "caught": round(float((bad < thr).mean()), 4), "conf": res["conf"]}


def reference_test(rows):
    """Судья 2: расстояние до диктора. Та же пара голосов, верный тон против чужого."""
    test = [r for r in rows if not r["train"] and r["where"] == "single" and r["c"] is not None]
    ref = {r["syl"]: r["c"] for r in rows if r["voice"] == "zf_001" and r["where"] == "single" and r["c"] is not None}
    good, bad = [], []
    for r in test:
        for t in (1, 2, 3, 4):
            c = ref.get(r["syl"][:-1] + str(t))
            if c is not None:
                (good if r["syl"].endswith(str(t)) else bad).append(distance(r["c"], c))
    g, b = np.array(good), np.array(bad)
    cut = max(np.linspace(0, 1.5, 301), key=lambda z: (g <= z).mean() + (b > z).mean())
    return {"cut": round(float(cut), 3), "false_alarm": round(float((g > cut).mean()), 4), "caught": round(float((b > cut).mean()), 4), "n_good": len(g), "n_bad": len(b)}


def bounds_test(items):
    """Точность границ слогов после переноса с диктора на другой голос: ошибка стыка в миллисекундах."""
    ref = {" ".join(i["syl"]): i for i in items if i["voice"] == "zf_001" and len(i["syl"]) == 2}
    err = []
    for it in items:
        if it["train"] or len(it["syl"]) != 2 or " ".join(it["syl"]) not in ref:
            continue
        r = ref[" ".join(it["syl"])]
        got = transfer_bounds(r["x"] / 32767, it["x"] / 32767, r["bounds"])
        err.append(abs(got[1][0] - it["bounds"][1][0]) * 1000)
    err = np.array(err)
    return {"n": len(err), "median_ms": round(float(np.median(err))), "p90_ms": round(float(np.percentile(err, 90)))}


def noise(snr):
    def f(x):
        p = np.sqrt(np.mean(x**2)) * 10 ** (-snr / 20)
        return x + rng.normal(0, p, len(x))

    return f


def flatten(k):
    """Сжимает размах высоты к середине голоса, не трогая звуки (PSOLA): так звучит робкий новичок."""

    def f(x):
        s = parselmouth.Sound(x, 16000)
        m = parselmouth.praat.call(s, "To Manipulation", 0.01, 70, 600)
        pt = parselmouth.praat.call(m, "Extract pitch tier")
        med = np.median([v for v in pitch(x)[1] if v > 0] or [150])
        parselmouth.praat.call(pt, "Formula", f"{med} * (self / {med}) ^ {k}")
        parselmouth.praat.call([pt, m], "Replace pitch tier")
        return parselmouth.praat.call(m, "Get resynthesis (overlap-add)").values[0]

    return f


def other_engines():
    """Те же четыре тона от чужих моделей (bench.py --set tones). Звук там из иероглифов, без нашей транскрипции."""
    out = []
    for f in sorted((D / "foreign").glob("*/*/*.wav")):
        x, sr = sf.read(f)
        x = trim(to_mono16(x, sr))
        if len(x) > 1600:
            out.append({"engine": f.parts[-3], "voice": f"{f.parts[-3]}/{f.parts[-2]}", "syl": [f.stem], "bounds": [(0.0, len(x) / 16000)], "x": x})
    return out


def main():
    items = [i for p in sorted(D.glob("part*.npy")) for i in np.load(p, allow_pickle=True)]
    rows = analyse(items)
    good = [r for r in rows if r["c"] is not None]
    tr = [r for r in good if r["train"]]
    judge = ToneJudge().fit(np.stack([features(r["c"]) for r in tr]), np.array([int(r["syl"][-1]) for r in tr]), [r["where"] for r in tr])
    (D / "judge.json").write_text(json.dumps(judge.p), encoding="utf-8")

    test_items = [i for i in items if not i["train"]]
    res = {"held_out": matrix(judge, [r for r in rows if not r["train"]], "новые голоса")}
    # Порог выбирается на обучающих голосах: не больше 3 % верных тонов под сомнением.
    tr_res = matrix(judge, [r for r in rows if r["train"]], "обучение (для порога)")
    thr = float(np.percentile(tr_res["ok_p"], 3))
    res["noise15"] = matrix(judge, analyse(test_items, noise(15)), "шум 15 дБ")
    res["flat70"] = matrix(judge, analyse(test_items, flatten(0.7)), "размах 70 %")
    res["flat40"] = matrix(judge, analyse(test_items, flatten(0.4)), "размах 40 %")
    fo = other_engines()
    for e in sorted({i["engine"] for i in fo}):
        res[f"engine_{e}"] = matrix(judge, analyse([i for i in fo if i["engine"] == e]), f"другой синтез: {e}")
    summary = {"thresholds": {"p": round(thr, 4), "sure": 0.8}, "tests": {k: rates(v, thr) for k, v in res.items()}, "reference": reference_test(rows), "bounds": bounds_test(items),
               "voices": {"train": len({r["voice"] for r in rows if r["train"]}), "test": len({r["voice"] for r in rows if not r["train"]})}}
    (D / "summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=1), encoding="utf-8")
    web = D / "web"
    web.mkdir(exist_ok=True)
    (web / "summary.json").write_text(json.dumps(summary, ensure_ascii=False), encoding="utf-8")
    ex = []
    voice = sorted({r["voice"] for r in rows if not r["train"]})[-1]  # мужской голос против женского диктора
    for t in (1, 2, 3, 4):
        me = next(r for r in rows if r["voice"] == voice and r["syl"] == f"ma{t}" and r["where"] == "single")
        it = next(i for i in items if i["voice"] == voice and i["syl"] == [f"ma{t}"])
        sf.write(web / f"ma{t}.wav", it["x"], 16000)
        for want in (1, 2, 3, 4):
            rf = next(r for r in rows if r["voice"] == "zf_001" and r["syl"] == f"ma{want}" and r["where"] == "single")
            p = judge.proba(features(me["c"]), "single")
            ex.append({"said": t, "want": want, "p": round(p[want], 4), "dist": round(distance(me["c"], rf["c"]), 3), "me": me["c"].round(3).tolist(), "ref": rf["c"].round(3).tolist()})
    (web / "examples.json").write_text(json.dumps({"voice": voice, "items": ex}), encoding="utf-8")
    print(json.dumps({k: {a: b for a, b in v.items() if a != "conf"} for k, v in summary["tests"].items()}, ensure_ascii=False, indent=0))
    print("порог", thr, "| сравнение с диктором", summary["reference"], "| границы", summary["bounds"])


if __name__ == "__main__":
    main()
