"""Проба 0.3, способ 1: контроль на записях, где тон известен заранее.

Первая версия проверялась на одиночных слогах Kokoro и показала 67 %. Виноват оказался контроль: вне фразы
Kokoro сам путает тоны (первый у него падает). Поэтому эталон правды здесь — живые носители:
  слоги  — два диктора (chen, davin); судья учится на одном и проверяется на другом, и наоборот;
  слова  — третий диктор (yue), 361 двусложное слово, и Kokoro там, где его тоны подтвердила другая модель;
           так же накрест: учимся на одном голосе, проверяем на другом.
Неверный тон = та же запись, но требуется другой тон. Плюс помехи: шум и сжатый размах («робкий новичок»).

Пишет judge.json (параметры судьи), summary.json (цифры и пороги), web/ (кривые и звук для страницы).
"""

import json
import sys
from pathlib import Path

sys.path[:0] = [str(Path(__file__).parents[1] / "common"), str(Path(__file__).parent)]
sys.stdout.reconfigure(encoding="utf-8")
import numpy as np
import parselmouth
import soundfile as sf
from asr import DATA, ToneZipformer
from pinyin import tone
from tonelib import ToneJudge, contour, distance, features, pitch, speaker_stats, syllable_features, to_mono16, transfer_bounds, trim, voiced_seconds

D = DATA / "probes" / "tones"
H = D / "human"
rng = np.random.default_rng(1)


def read(f):
    x, sr = sf.read(f)
    return trim(to_mono16(x, sr))


def singles(folder):
    out = []
    for f in sorted((H / folder).glob("*.mp3")):
        x = read(f)
        if len(x) > 1600:
            out.append({"voice": folder, "syl": [f.stem], "bounds": [(0.0, len(x) / 16000)], "x": x})
    return out


def words():
    """Границы слогов в словах диктора переносятся с Kokoro (там они известны точно) — так же, как потом ученику."""
    out = []
    for f in sorted(D.glob("wordref*.npy")):  # делает word_refs.py: синтез долгий и от метода не зависит
        for w in np.load(f, allow_pickle=True):
            x = read(H / "yue" / f"{w['w']}.mp3")
            out.append({"voice": "yue", "word": w["w"], "syl": w["syl"], "bounds": transfer_bounds(w["ref"].astype(np.float64), x, w["bounds"]), "x": x})
    if not out:
        sys.exit("Нет эталонов слов: сначала word_refs.py")
    return sorted(out, key=lambda i: i["word"])


def synth_words():
    """Второй голос для слов: Kokoro. Берутся только слова, где независимая пиньинь-модель слышит заявленные тоны:
    сам по себе синтез эталоном быть не может, этому научила первая версия проверки."""
    z, out, total = ToneZipformer(4), [], 0
    for f in sorted(D.glob("wordref*.npy")):
        for w in np.load(f, allow_pickle=True):
            total += 1
            h = z(w["ref"])
            if [tone(a) for a in h] == [tone(a) for a in w["syl"]]:
                out.append({"voice": "zf_001", "word": w["w"], "syl": w["syl"], "bounds": w["bounds"], "x": w["ref"].astype(np.float64)})
    print(f"слов Kokoro с подтверждёнными тонами: {len(out)} из {total}")
    return out


def analyse(items, degrade=None):
    rows, by = [], {}
    for it in items:
        x = degrade(it["x"]) if degrade else it["x"]
        by.setdefault(it["voice"], []).append({**it, "x": x, "pf": pitch(x)})
    for v, its in by.items():
        st = speaker_stats([i["pf"][1] for i in its])
        for n, it in enumerate(its):
            cs = [contour(*it["pf"], st, a, b) for a, b in it["bounds"]]
            sec = [voiced_seconds(*it["pf"], a, b) for a, b in it["bounds"]]
            for i, s in enumerate(it["syl"]):
                w = "single" if len(it["syl"]) == 1 else "first" if i == 0 else "last"
                rows.append({"voice": v, "n": it.get("n", n), "i": i, "syl": s, "tone": tone(s), "where": w, "c": cs[i], "f": None if cs[i] is None else syllable_features(cs, sec, i)})
    return rows


def fit(rows):
    r = [x for x in rows if x["c"] is not None]
    return ToneJudge().fit(np.stack([x["f"] for x in r]), np.array([x["tone"] for x in r]), [x["where"] for x in r])


def judge_rows(judge, rows):
    """По каждому слогу: вероятность заявленного тона и вероятности трёх чужих."""
    out = []
    for r in rows:
        if r["tone"] == 5:
            continue
        if r["c"] is None:
            out.append({**r, "lost": True})
            continue
        p = judge.proba(r["f"], r["where"], (1, 2, 3, 4))
        out.append({**r, "best": max(p, key=p.get), "ok_p": p.get(r["tone"], 0), "bad_p": [p[t] for t in (1, 2, 3, 4) if t != r["tone"] and t in p]})
    return out


def rates(rows, thr):
    seen = [r for r in rows if "best" in r]
    conf = {str(w): {str(h): sum(r["tone"] == w and r["best"] == h for r in seen) for h in (1, 2, 3, 4)} for w in (1, 2, 3, 4)}
    bad = np.array([p for r in seen for p in r["bad_p"]])
    return {"n": len(seen), "lost": len(rows) - len(seen), "accuracy": round(float(np.mean([r["best"] == r["tone"] for r in seen])), 4),
            "false_alarm": round(float(np.mean([r["ok_p"] < thr for r in seen])), 4), "caught": round(float((bad < thr).mean()), 4), "conf": conf}


def noise(snr):
    return lambda x: x + rng.normal(0, np.sqrt(np.mean(x**2)) * 10 ** (-snr / 20), len(x))


def flatten(k):
    """Сжимает размах высоты к середине голоса, не трогая звуки (PSOLA)."""

    def f(x):
        m = parselmouth.praat.call(parselmouth.Sound(x, 16000), "To Manipulation", 0.01, 70, 600)
        pt = parselmouth.praat.call(m, "Extract pitch tier")
        v = pitch(x)[1]
        med = float(np.median(v[v > 0])) if (v > 0).any() else 150.0
        parselmouth.praat.call(pt, "Formula", f"{med} * (self / {med}) ^ {k}")
        parselmouth.praat.call([pt, m], "Replace pitch tier")
        return parselmouth.praat.call(m, "Get resynthesis (overlap-add)").values[0]

    return f


def by_reference(a, b):
    """Судья 2: только расстояние до кривой другого диктора. Порог подобран тут же, то есть это его лучший случай."""
    ref = {r["syl"]: r["c"] for r in b if r["c"] is not None}
    good, bad = [], []
    for r in a:
        for t in (1, 2, 3, 4):
            c = ref.get(r["syl"][:-1] + str(t))
            if c is not None and r["c"] is not None:
                (good if t == r["tone"] else bad).append(distance(r["c"], c))
    g, b = np.array(good), np.array(bad)
    cut = max(np.linspace(0, 2, 401), key=lambda z: (g <= z).mean() + (b > z).mean())
    return {"cut": round(float(cut), 3), "false_alarm": round(float((g > cut).mean()), 4), "caught": round(float((b > cut).mean()), 4), "n_good": len(g), "n_bad": len(b)}


def by_pinyin_model(items):
    """Судья 3: акустическая модель, которая пишет пиньинь с тонами. Совсем другой принцип, поэтому годится для сверки."""
    z, n, hit, lost = ToneZipformer(4), 0, 0, 0
    for it in items:
        h = z(it["x"].astype(np.float32))
        if len(h) != len(it["syl"]):
            lost += len(it["syl"])
            continue
        for s, g in zip(it["syl"], h):
            if tone(s) != 5:
                n += 1
                hit += tone(s) == tone(g)
    return {"n": n, "lost": lost, "accuracy": round(hit / max(1, n), 4)}


def transplant(items, rows):
    """Настоящая ошибка тона живым голосом: слову пересаживается высота слова с ДРУГИМ тоном (PSOLA).

    own — пересажена своя же кривая: показывает, сколько портит сама обработка."""
    st = speaker_stats([pitch(i["x"])[1] for i in items])
    curve = {(r["n"], r["i"]): r["c"] for r in rows}
    full = [n for n, it in enumerate(items) if all(tone(s) != 5 for s in it["syl"]) and all(curve.get((n, i)) is not None for i in (0, 1))]
    out = {"own": [], "other": []}
    for n in full:
        it = items[n]
        donors = [d for d in full if d % 2 == n % 2 and all(tone(a) != tone(b) for a, b in zip(it["syl"], items[d]["syl"]))]
        if not donors:
            continue
        for kind, d in (("own", n), ("other", int(rng.choice(donors)))):
            m = parselmouth.praat.call(parselmouth.Sound(it["x"], 16000), "To Manipulation", 0.01, 70, 600)
            pt = parselmouth.praat.call(m, "Extract pitch tier")
            parselmouth.praat.call(pt, "Remove points between", 0, 99)
            t, f = pitch(it["x"])
            for i, (a, b) in enumerate(it["bounds"]):
                on = t[(f > 0) & (t >= a) & (t <= b)]
                if len(on) < 4:
                    break
                for q, v in zip(np.linspace(on[0], on[-1], 20), curve[(d, i)]):
                    parselmouth.praat.call(pt, "Add point", float(q), float(2 ** ((v * st["range"] + st["mid"]) / 12)))
            parselmouth.praat.call([pt, m], "Replace pitch tier")
            x = parselmouth.praat.call(m, "Get resynthesis (overlap-add)").values[0]
            out[kind].append({**it, "n": n, "x": x, "real": [tone(s) for s in items[d]["syl"]]})
    return out


def transplant_test(items, rows, judge, thr):
    """Что скажут судьи: наш (по высоте), пиньинь-модель (по звуку) и оба вместе."""
    z, res = ToneZipformer(4), {}
    for kind, its in transplant(items, rows).items():
        te = {(r["n"], r["i"]): r for r in judge_rows(judge, analyse(its))}
        c = {"n": 0, "pitch": 0, "pinyin": 0, "both": 0, "any": 0, "pinyin_heard_new": 0}
        for it in its:
            h = z(it["x"].astype(np.float32))
            for i, s in enumerate(it["syl"]):
                r = te.get((it["n"], i))
                if r is None or "best" not in r or len(h) != 2:
                    continue
                a, b = r["ok_p"] < thr, tone(h[i]) != tone(s)
                c["n"] += 1
                c["pitch"] += a
                c["pinyin"] += b
                c["both"] += a and b
                c["any"] += a or b
                c["pinyin_heard_new"] += tone(h[i]) == it["real"][i]
        res[kind] = {k: v if k == "n" else round(v / max(1, c["n"]), 4) for k, v in c.items()}
    return res


def main():
    chen, davin, yue, kok = singles("chen"), singles("davin"), words(), synth_words()
    rc, rd, ry, rk = analyse(chen), analyse(davin), analyse(yue), analyse(kok)
    # Всегда чужой голос: судья учится на одном человеке и проверяется на другом, как это будет с учеником.
    sets = {"single": [(rc, davin, rd), (rd, chen, rc)], "word": [(rk, yue, ry), (ry, kok, rk)]}

    # Порог на вероятность: 5 % верных тонов под сомнением. Отдельно для слогов и слов, по перекрёстной проверке.
    clean = {k: [x for tr, _, te in v for x in judge_rows(fit(tr), te)] for k, v in sets.items()}
    thr = {k: float(np.percentile([r["ok_p"] for r in v if "ok_p" in r], 5)) for k, v in clean.items()}
    tests = {f"{k}_clean": rates(v, thr[k]) for k, v in clean.items()}
    for name, deg in (("noise15", noise(15)), ("flat70", flatten(0.7)), ("flat40", flatten(0.4))):
        for k, v in sets.items():
            rows = []
            for j, (tr, items, _) in enumerate(v):
                te = analyse(items, deg)
                rows += judge_rows(fit(tr), te)
            tests[f"{k}_{name}"] = rates(rows, thr[k])
    moved = transplant_test(yue, ry, fit(rk), thr["word"])
    ref = by_reference(rd, rc)
    pin = {"single": by_pinyin_model(chen + davin), "word": by_pinyin_model(yue)}

    judge = ToneJudge({**fit(rc + rd).p, **fit(ry + rk).p})  # у слогов и слов разные признаки
    (D / "judge.json").write_text(json.dumps(judge.p), encoding="utf-8")
    summary = {"thresholds": {**{k: round(v, 4) for k, v in thr.items()}, "sure": 0.8}, "tests": tests, "reference": ref, "pinyin_model": pin, "transplant": moved}
    web = D / "web"
    web.mkdir(exist_ok=True)
    for f in (D / "summary.json", web / "summary.json"):
        f.write_text(json.dumps(summary, ensure_ascii=False, indent=1), encoding="utf-8")
    # Пример для страницы: говорит davin, судья учился только на chen, кривая диктора тоже chen.
    j2, ex = fit(rc), []
    for t in (1, 2, 3, 4):
        me = next(r for r in rd if r["syl"] == f"ma{t}")
        sf.write(web / f"ma{t}.wav", next(i["x"] for i in davin if i["syl"] == [f"ma{t}"]), 16000)
        p = j2.proba(me["f"], "single", (1, 2, 3, 4))
        for want in (1, 2, 3, 4):
            rf = next(r for r in rc if r["syl"] == f"ma{want}")
            ex.append({"said": t, "want": want, "p": round(p[want], 4), "dist": round(distance(me["c"], rf["c"]), 3), "me": me["c"].round(3).tolist(), "ref": rf["c"].round(3).tolist()})
    (web / "examples.json").write_text(json.dumps({"voice": "davin", "items": ex}), encoding="utf-8")
    for k, v in tests.items():
        print(f"{k:16} слогов {v['n']:4} потеряно {v['lost']:3} тон угадан {100 * v['accuracy']:.1f} %  поймано неверных {100 * v['caught']:.1f} %  зря отругано {100 * v['false_alarm']:.1f} %")
    for k in ("single_clean", "word_clean"):
        print(k, tests[k]["conf"])
    print("пересадка тона:", json.dumps(moved))
    print("порог", thr, "| только расстояние до диктора", ref, "| пиньинь-модель", pin)


if __name__ == "__main__":
    main()
