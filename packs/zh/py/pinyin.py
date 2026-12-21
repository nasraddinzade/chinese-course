"""Пиньинь для проверок: разбор слогов, выравнивание, сравнение с эталоном.

Слог внутри проверок записывается как «hao3»: буквы без диакритики (ü = v) и тон 1–5, где 5 — нейтральный.
"""

import re
import unicodedata

MARKS = {"\u0304": 1, "\u0301": 2, "\u030c": 3, "\u0300": 4}
INITIALS = ["zh", "ch", "sh", "b", "p", "m", "f", "d", "t", "n", "l", "g", "k", "h", "j", "q", "x", "r", "z", "c", "s", "y", "w"]


def split_tone(s):
    """«hǎo» → («hao», 3); «hao3» → («hao», 3); без знака — тон 5."""
    tone, out = 5, []
    for ch in unicodedata.normalize("NFD", s.lower()):
        if ch in MARKS:
            tone = MARKS[ch]
        elif ch == "\u0308":
            out[-1] = "v"
        elif ch.isdigit():
            tone = int(ch) or 5
        elif ch.isalpha():
            out.append(ch)
    return "".join(out).replace("ü", "v"), tone


def syl(s):
    base, tone = split_tone(s)
    return f"{base}{tone}"


def base(s):
    return s.rstrip("012345")


def tone(s):
    return int(s[-1]) if s[-1:].isdigit() else 5


def merge_erhua(syls):
    """wan2 er5 → wanr2. Слово 儿/二/耳 с собственным тоном (er2, er3, er4) не трогаем."""
    out = []
    for s in syls:
        if base(s) == "er" and tone(s) in (5, 2) and out and base(out[-1])[-1:] != "r":
            out[-1] = f"{base(out[-1])}r{tone(out[-1])}"
        else:
            out.append(s)
    return out


def strip_r(b):
    """Для сравнения «слышно/не слышно»: эризация и n перед ней часто сливаются (dianr ~ diar)."""
    return re.sub(r"n?g?r$", "", b) if len(b) > 2 and b.endswith("r") else b


def align(ref, hyp, same):
    """Выравнивание по Левенштейну: список пар (i или None, j или None)."""
    n, m = len(ref), len(hyp)
    d = [[0.0] * (m + 1) for _ in range(n + 1)]
    for i in range(n + 1):
        d[i][0] = i
    for j in range(m + 1):
        d[0][j] = j
    cost = [[same(ref[i], hyp[j]) for j in range(m)] for i in range(n)]
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            d[i][j] = min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost[i - 1][j - 1])
    i, j, out = n, m, []
    while i or j:
        if i and j and abs(d[i][j] - d[i - 1][j - 1] - cost[i - 1][j - 1]) < 1e-9:
            out.append((i - 1, j - 1)); i -= 1; j -= 1
        elif i and abs(d[i][j] - d[i - 1][j] - 1) < 1e-9:
            out.append((i - 1, None)); i -= 1
        else:
            out.append((None, j - 1)); j -= 1
    return out[::-1]


# Одно и то же слово, записанное по-разному: 谁 читают shéi и shuí, 哦 распознаватель пишет как 哟, 嗯 бывает en, ng и n.
TWINS = ({"shei", "shui"}, {"o", "yo"}, {"en", "ng", "n", "m"})


def same_base(a, b):
    x, y = base(a), base(b)
    if x == y or any(x in t and y in t for t in TWINS):
        return 0.0
    if strip_r(x) == strip_r(re.sub(r"(ng|n)$", "", y)) or strip_r(y) == strip_r(re.sub(r"(ng|n)$", "", x)):
        if x.endswith("r") or y.endswith("r"):
            return 0.0
    return 1.0 if x[:1] != y[:1] else 0.7


def same_toned(a, b):
    return min(1.0, same_base(a, b) + (0 if tone(a) == tone(b) else 0.3))


def hanzi_to_syls(text):
    """Иероглифы → слоги по словарю (pypinyin). Числа цифрами сюда не подавать."""
    from pypinyin import Style, lazy_pinyin

    han = re.sub(r"[^\u3400-\u9fff]", "", text)
    raw = lazy_pinyin(han, style=Style.TONE3, neutral_tone_with_five=True, v_to_u=False)
    return merge_erhua([syl(x) for x in raw])


if __name__ == "__main__":  # самопроверка на заведомо известных парах
    assert syl("hǎo") == "hao3" and syl("lǜ") == "lv4" and syl("me") == "me5"
    assert merge_erhua(["wan2", "er5"]) == ["wanr2"]
    assert hanzi_to_syls("你好") == ["ni3", "hao3"]
    assert same_base("nar3", "na3") == 0 and same_base("hang2", "xing2") == 1
    assert same_base("shei2", "shui2") == 0 and same_base("o5", "yo5") == 0 and same_base("shui3", "sui3") > 0
    assert [p for p in align(["a1", "b1"], ["a1"], same_base)] == [(0, 0), (1, None)]
    print("ok")
