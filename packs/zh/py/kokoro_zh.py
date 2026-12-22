"""Kokoro v1.1-zh, которому вместо иероглифов подаётся проверенный пиньинь.

Встроенный разбор иероглифов ошибается на многозначных (还书 → hái shū), а транскрипция из урока уже
проверена. Заодно модель отдаёт длительности звуков, то есть точные границы слогов диктора.
"""
import os
import sys
import warnings
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
DATA = Path(os.environ.get("CHINESE_COURSE_DATA") or Path(__file__).resolve().parents[4] / "chinese-course-data")
os.environ.setdefault("HF_HOME", str(DATA / "hf"))
os.environ["HF_HUB_OFFLINE"] = "1"
warnings.filterwarnings("ignore")

import torch  # noqa: E402
from pypinyin.contrib.tone_convert import to_finals, to_initials  # noqa: E402

from pinyin import base, tone  # noqa: E402

DIR = DATA / "models" / "kokoro-v1.1-zh"
FRAME = 600 / 24000
# Длительности модели отстают от звука: сама библиотека kokoro вычитает те же 3 кадра, когда считает время английских слов.
# Проверено на 83 смычках (t, d, k…): без поправки граница стоит на 40 мс позже середины паузы.
LAG = 3 * FRAME


# Слова, которые разработчики вставляют в китайскую речь, в обозначениях Kokoro.
LATIN = {"AI Agent": "ˌAˈI ˈAʤᵊnt", "AI": "ˌAˈI", "Agent": "ˈAʤᵊnt", "bug": "bˈʌɡ", "APP": "ˈæp", "API": "ˌApˌiˈI", "OK": "ˌOkˈA", "K": "kˈA"}


def phonemes(syl):
    """«hao3» → «ㄏㄠ3», «wanr2» → «万R2»."""
    from misaki.zh_frontend import ZH_MAP

    b, t = base(syl), tone(syl)
    r = len(b) > 2 and b.endswith("r")
    b = b[:-1] if r else b
    b = "en" if b in ("ng", "n", "m") else b  # 嗯
    ini, fin = to_initials(b, strict=True), to_finals(b, strict=True, v_to_u=False)
    fin = fin.replace("ü", "v").replace("ê", "ie")
    if fin == "i" and ini in ("z", "c", "s"):
        fin = "ii"
    elif fin == "i" and ini in ("zh", "ch", "sh", "r"):
        fin = "iii"
    if fin in ("ve", "ue"):
        fin = "ve"
    return (ZH_MAP[ini] if ini else "") + ZH_MAP[fin] + ("R" if r else "") + str(t)


class Kokoro:
    def __init__(self, threads=4):
        torch.set_num_threads(threads)
        from kokoro import KModel

        self.model = KModel(repo_id="hexgrad/Kokoro-82M-v1.1-zh", config=str(DIR / "config.json"), model=str(DIR / "kokoro-v1_1-zh.pth")).eval()
        self.packs = {}

    def voices(self):
        return sorted(p.stem for p in (DIR / "voices").glob("z*.pt"))

    @torch.no_grad()
    def say(self, parts, voice="zf_001", speed=1.0):
        """parts — слоги и знаки препинания: ["ni2", "hao3", "!"]. Возвращает (звук 24 кГц, границы слогов в секундах)."""
        if speed < 1:
            # Замер (tts/short_words.py): на 0.9 и ниже модель приписывает перед словом лишний слог в 60–98 % случаев.
            raise ValueError("Kokoro: темп ниже 1.0 портит начало слова, замедляйте готовый звук")
        if voice not in self.packs:
            self.packs[voice] = torch.load(DIR / "voices" / f"{voice}.pt", weights_only=True)
        ps, spans = "", []
        for p in parts:
            if isinstance(p, dict):  # латиница внутри фразы: звуки английские, границы тоже нужны
                s = f" {LATIN[p['latin']]} "
            else:
                s = phonemes(p) if p[-1:].isdigit() else p
            if isinstance(p, dict) or p[-1:].isdigit():
                spans.append((len(ps), len(ps) + len(s)))
            ps += s
        o = self.model(ps, self.packs[voice][len(ps) - 1], speed, return_output=True)
        c = torch.cumsum(o.pred_dur, 0).tolist()  # c[0] — начальная тишина, c[k] — конец k-го знака
        return o.audio.numpy(), [(max(0.0, c[a] * FRAME - LAG), c[b] * FRAME - LAG) for a, b in spans]
