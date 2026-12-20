"""Озвучка примера разговора: Kokoro по пиньиню, у каждого свой голос, собеседник чуть быстрее. Сверка двумя судьями.

python voice_talk.py samples/talk-10.1.json
"""
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).parent
sys.path[:0] = [str(HERE.parent / "common"), str(HERE.parent / "tones")]
sys.stdout.reconfigure(encoding="utf-8")
import numpy as np
import soundfile as sf
from asr import SenseVoice, ToneZipformer
from kokoro_zh import Kokoro
from pinyin import align, base, hanzi_to_syls, same_base, syl, tone
from pypinyin.contrib.tone_convert import to_initials  # noqa: F401  (проверка, что словарь слогов на месте)

VOICE = {"Анна": ("zf_001", 1.0), "Тётя Ли": ("zf_024", 1.12), "тётя Ли": ("zf_024", 1.12), "Чэнь Сяомин": ("zm_010", 1.12)}
SYL = re.compile(r"(?:zh|ch|sh|[bpmfdtnlgkhjqxrzcsyw])?(?:iang|iong|uang|ueng|ang|eng|ing|ong|iao|ian|uai|uan|ai|ei|ao|ou|an|en|er|ia|ie|iu|in|ua|uo|ui|un|ve|ue|vn|a|o|e|i|u|v)r?")


def spoken(text, py):
    """Словарный пиньинь → как это звучит: 一, 不 и третий перед третьим. Возвращает слоги и знаки препинания."""
    import subprocess

    js = "import('./probes/content/check.mjs').then(m=>console.log(JSON.stringify(m.syllables(process.argv[1]))))"
    raw = json.loads(subprocess.run(["node", "-e", js, py], capture_output=True, text=True, encoding="utf-8", cwd=HERE.parents[1]).stdout)
    s = [x.replace("ü", "v") for x in raw]
    out, k, han = [], 0, []
    for c in text:
        if "\u4e00" <= c <= "\u9fff":
            if c == "儿" and k and base(s[k - 1]).endswith("r") and base(s[k - 1]) != "er":
                continue
            out.append(s[k])
            han.append((len(out) - 1, c))
            k += 1
        elif c in "，、：；":
            out.append(",")
        elif c in "。！？…":
            out.append({"。": ".", "！": "!", "？": "?", "…": "."}[c])
    assert k == len(s), (text, py, s)
    for n, (i, c) in enumerate(han):
        nxt = out[i + 1] if i + 1 < len(out) and out[i + 1][-1].isdigit() else None
        prev = han[n - 1][1] if n else ""
        if c == "不" and nxt and tone(nxt) == 4:
            out[i] = "bu2"
        if c == "一" and nxt and prev not in "第十二三四五六七八九" + "期" and han[n + 1][1] not in "二三四五六七八九十月号点":
            out[i] = "yi2" if tone(nxt) == 4 or han[n + 1][1] == "个" else "yi4"
    for i in range(len(out) - 1):
        if out[i][-1] == "3" and out[i + 1][-1] == "3":
            out[i] = out[i][:-1] + "2"
    return out


f = HERE / sys.argv[1]
talk = json.loads(f.read_text(encoding="utf-8"))
k, sv, tz = Kokoro(6), SenseVoice(), ToneZipformer()
from tonelib import to_mono16

parts, n, bad1, bad2 = [], 0, 0, 0
for l in talk["lines"]:
    v, speed = VOICE[l["who"]]
    said = spoken(l["text"], l["py"])
    x, _ = k.say(said, v, speed)
    y = to_mono16(x, 24000).astype(np.float32)
    ref = [a for a in said if a[-1].isdigit()]
    text = sv(y)
    g, h = hanzi_to_syls(text), tz(y)
    miss = lambda q: [ref[i] for i, j in align(ref, q, same_base) if i is not None and (j is None or same_base(ref[i], q[j]) > 0)]
    m1, m2 = miss(g), miss(h)
    n, bad1, bad2 = n + len(ref), bad1 + len(m1), bad2 + len(m2)
    if m1:
        print(l["who"], l["text"], "| SenseVoice:", text, m1, "| пиньинь-модель:", m2)
    parts += [x * 0.09 / max(1e-4, np.sqrt(np.mean(x[np.abs(x) > 0.01] ** 2))), np.zeros(int(24000 * 0.35))]
sf.write(f.with_suffix(".mp3"), np.clip(np.concatenate(parts), -1, 1), 24000, format="MP3")
print(f"слогов {n}, SenseVoice не подтвердил {bad1}, пиньинь-модель {bad2}; длительность {sum(map(len, parts)) / 24000:.0f} с")
