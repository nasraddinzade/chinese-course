"""Проба 0.1: правильно ли модели озвучки читают фразы.

Два независимых способа:
  1) обычное распознавание (SenseVoice): иероглифы → слоги. Ловит пропуски, выпадения, чужие слова,
     но НЕ ловит неверное чтение многозначного иероглифа (модель допишет 银行 по смыслу);
  2) акустическая модель, которая пишет пиньинь с тонами. Ловит чтение, но сама иногда ошибается.
Поэтому сначала контроль: Kokoro читает фразы по эталонному пиньиню и по заведомо испорченному.
Доля пойманной порчи и ложных тревог показывает, чего стоит каждая находка.

python verify.py control | python verify.py all
"""

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parents[1] / "common"))
sys.stdout.reconfigure(encoding="utf-8")
import numpy as np
import soundfile as sf
from asr import DATA, SenseVoice, ToneZipformer
from pinyin import align, hanzi_to_syls, same_base, same_toned, tone

ROOT = Path(__file__).resolve().parents[2]
PHR = json.loads((ROOT / "probes/common/phrases.json").read_text(encoding="utf-8"))["phrases"]
OUT = DATA / "probes" / "tts"

# Порча: правдоподобное неверное чтение ровно тех слогов, из-за которых фраза в наборе.
BAD = {"p03": {1: "xing2"}, "p04": {3: "hang2"}, "p05": {1: "chang2"}, "p06": {4: "zhang3"}, "p08": {3: "le5"}, "p09": {3: "hai2"},
       "p10": {1: "de5"}, "p11": {2: "dei3"}, "p12": {5: "chong2"}, "p13": {1: "zhong4"}, "p14": {2: "yi1"}, "p17": {3: "bu4"},
       "p23": {2: "chai1"}, "p26": {4: "huan2"}, "p30": {2: "le4", 7: "yue4"}}


def load(path):
    import parselmouth

    x, sr = sf.read(path, dtype="float64")
    x = x.mean(axis=1) if x.ndim > 1 else x
    if sr != 16000:
        x = parselmouth.Sound(x, sr).resample(16000, 50).values[0]
    return x.astype(np.float32)


def allowed(p, i):
    return [p["pinyin"].split()[i]] + p.get("alt", {}).get(str(i), [])


def check(p, x, sense, ton):
    ref = p["pinyin"].split()
    text = sense(x)
    h1 = hanzi_to_syls(text)
    miss = [i for i, j in align(ref, h1, same_base) if i is not None and (j is None or same_base(ref[i], h1[j]) > 0)]
    extra = sum(1 for i, j in align(ref, h1, same_base) if i is None)
    h2 = ton(x)
    pair = {i: h2[j] for i, j in align(ref, h2, same_toned) if i is not None and j is not None}
    sounds, tones = [], []
    for i in range(len(ref)):
        got = pair.get(i)
        ok = allowed(p, i)
        if got is None or all(same_base(a, got) > 0 for a in ok):
            sounds.append(i)
        elif all(tone(a) != tone(got) for a in ok) and tone(got) != 5 and tone(ref[i]) != 5:
            tones.append(i)
    return {"asr": text, "asr_wrong": miss, "asr_extra": extra, "heard": " ".join(h2), "sound_wrong": sounds, "tone_wrong": tones,
            "focus_wrong": [i for i in p["focus"] if i in sounds or i in tones], "n": len(ref)}


def control():
    from kokoro_zh import Kokoro

    k, sense, ton = Kokoro(4), SenseVoice(), ToneZipformer()
    from tonelib import to_mono16

    stat = {"good_syl": 0, "good_asr": 0, "good_sound": 0, "good_tone": 0, "bad": 0, "caught_asr": 0, "caught_pinyin": 0}
    rows = []
    for voice in ("zf_001", "zm_010", "zf_032"):
        for p in PHR:
            ref = p["pinyin"].split()
            for kind, change in (("good", {}), ("bad", BAD.get(p["id"]))):
                if change is None:
                    continue
                said = [change.get(i, s) for i, s in enumerate(ref)]
                x, _ = k.say(said + ["."], voice)
                r = check(p, to_mono16(x, 24000).astype(np.float32), sense, ton)
                rows.append({"voice": voice, "id": p["id"], "kind": kind, **r})
                if kind == "good":
                    stat["good_syl"] += r["n"]
                    stat["good_asr"] += len(r["asr_wrong"])
                    stat["good_sound"] += len(r["sound_wrong"])
                    stat["good_tone"] += len(r["tone_wrong"])
                else:
                    stat["bad"] += len(change)
                    stat["caught_asr"] += sum(i in r["asr_wrong"] for i in change)
                    stat["caught_pinyin"] += sum(i in r["sound_wrong"] or i in r["tone_wrong"] for i in change)
    (OUT / "control.json").write_text(json.dumps({"stat": stat, "rows": rows}, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps(stat))
    for r in rows:
        if r["kind"] == "bad" and r["voice"] == "zf_001":
            print(r["id"], "испорчено", BAD[r["id"]], "| SenseVoice:", r["asr"], r["asr_wrong"], "| пиньинь:", r["heard"], r["sound_wrong"], r["tone_wrong"])


def everything():
    sense, ton = SenseVoice(), ToneZipformer()
    res = {}
    for d in sorted(OUT.iterdir()):
        if not (d / "result.json").exists() or d.name.endswith(("-short", "-repeat", "-ac", "-ac-repeat")):
            continue
        for v in sorted(x for x in d.iterdir() if x.is_dir()):
            rows = {}
            for p in PHR:
                f = v / f"{p['id']}.wav"
                if f.exists():
                    rows[p["id"]] = check(p, load(f), sense, ton)
            n = sum(r["n"] for r in rows.values())
            s = {"phrases": len(rows), "syl": n, "asr_err": sum(len(r["asr_wrong"]) + r["asr_extra"] for r in rows.values()),
                 "sound_err": sum(len(r["sound_wrong"]) for r in rows.values()), "tone_err": sum(len(r["tone_wrong"]) for r in rows.values()),
                 "focus_err": sum(len(r["focus_wrong"]) for r in rows.values()), "focus": sum(len(p["focus"]) for p in PHR if p["id"] in rows)}
            res[f"{d.name}/{v.name}"] = {"stat": s, "rows": rows}
            print(d.name, v.name, json.dumps(s))
            for p in PHR:
                r = rows.get(p["id"])
                if r and (r["asr_wrong"] or r["asr_extra"] or r["focus_wrong"]):
                    ref = p["pinyin"].split()
                    print("   ", p["id"], p["text"], "| ASR:", r["asr"], "| слышно:", r["heard"], "| ловушки:", [ref[i] for i in r["focus_wrong"]])
    (OUT / "verify.json").write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding="utf-8")


sys.path.insert(0, str(Path(__file__).parents[1] / "tones"))
{"control": control, "all": everything}[sys.argv[1] if len(sys.argv) > 1 else "all"]()
