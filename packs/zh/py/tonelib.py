"""Анализ тонов: высота голоса (Praat), границы слогов, нормировка на голос, два независимых судьи.

Судья 1 — классификатор: «какой это тон?» (LDA по форме контура, обучен на многих голосах).
Судья 2 — сравнение с диктором: расстояние между контурами одного и того же слога.
Оба работают в полутонах относительно собственной середины голоса говорящего, поэтому мужской
голос сравнивается с женским без поправок.
"""

import numpy as np
import parselmouth
from scipy.fft import dct
from scipy.signal import butter, sosfiltfilt
from scipy.spatial.distance import cdist

STEP = 0.01  # шаг контура, с
POINTS = 20  # точек на слог после нормировки по времени


def to_mono16(x, sr):
    x = np.asarray(x, dtype=np.float64)
    if x.ndim > 1:
        x = x.mean(axis=1)
    if sr != 16000:
        x = parselmouth.Sound(x, sr).resample(16000, 50).values[0]
    return x


def clean(x, sr=16000):
    """Запись с микрофона → звук для анализа: без гула и толчка при включении, с обычной громкостью.

    На записях ученика первые 0,7 с занимал затухающий низкий гул громче самой речи, и он считался первым слогом.
    Ниже 75 Гц в речи ничего нужного нет. Громкость берётся по речи (95-й процентиль), а не по пику: пик даёт щелчок клавиши."""
    x = np.asarray(x, dtype=np.float64)
    if len(x) < sr // 10 or not np.any(x):
        return x
    y = sosfiltfilt(butter(4, 75, "highpass", fs=sr, output="sos"), x - np.median(x))
    n = sr // 50
    e = np.sqrt((y[: len(y) // n * n].reshape(-1, n) ** 2).mean(1))
    return np.clip(y * 0.1 / max(np.percentile(e, 95), 1e-5), -1, 1)


def pitch(x, sr=16000):
    """F0 в Гц с шагом STEP (0 — нет голоса). Два прохода: второй с границами под этот голос,
    иначе на низком третьем тоне Praat чаще ошибается на октаву."""
    snd = parselmouth.Sound(np.asarray(x, dtype=np.float64), sr)
    if snd.duration < 0.09:
        return np.zeros(0), np.zeros(0)
    f = snd.to_pitch_ac(time_step=STEP, pitch_floor=70, pitch_ceiling=600).selected_array["frequency"]
    v = f[f > 0]
    lo, hi = (70, 600)
    if len(v) > 5:
        q1, q3 = np.percentile(v, [25, 75])
        lo, hi = max(55, q1 * 0.6), min(700, q3 * 1.9)
    p = snd.to_pitch_ac(time_step=STEP, pitch_floor=lo, pitch_ceiling=hi, very_accurate=False, octave_jump_cost=0.5)
    return p.xs(), p.selected_array["frequency"]


def speaker_stats(f0s):
    """Середина и размах голоса в полутонах по всем записям говорящего."""
    v = np.concatenate([f[f > 0] for f in f0s]) if f0s else np.zeros(0)
    if len(v) < 10:
        return None
    st = 12 * np.log2(v)
    lo, mid, hi = np.percentile(st, [10, 50, 90])
    return {"mid": float((lo + hi) / 2), "range": float(max(4.0, hi - lo)), "median": float(mid)}


def voiced_span(t, f, start=None, end=None, max_gap=0.08):
    """Самый длинный голосовой участок в [start, end]; короткие разрывы (скрип третьего тона) склеиваются."""
    on = f > 0
    if start is not None:
        on = on & (t >= start) & (t <= end)
    idx = np.flatnonzero(on)
    if not len(idx):
        return None
    groups = np.split(idx, np.flatnonzero(np.diff(idx) > max_gap / STEP) + 1)
    g = max(groups, key=len)
    return g if len(g) >= 4 else None


def contour(t, f, stats, start=None, end=None):
    """Контур слога: POINTS значений в долях размаха голоса (0 — середина, ±0.5 — края)."""
    g = voiced_span(t, f, start, end)
    if g is None:
        return None
    st = (12 * np.log2(f[g]) - stats["mid"]) / stats["range"]
    tt = t[g]
    if len(tt) >= 8:  # края слога портят согласные: срезаем по 8 %
        k = max(1, int(len(tt) * 0.08))
        tt, st = tt[k:-k], st[k:-k]
    if len(st) >= 5:  # медианный фильтр от одиночных выбросов
        pad = np.pad(st, 2, mode="edge")
        st = np.median(np.lib.stride_tricks.sliding_window_view(pad, 5), axis=1)
    return np.interp(np.linspace(tt[0], tt[-1], POINTS), tt, st)


def features(c):
    """Форма контура: уровень, наклон, изгиб и ещё два коэффициента DCT, плюс начало, минимум и конец."""
    d = dct(c, norm="ortho")[:5] / np.sqrt(POINTS)
    return np.concatenate([d, [c[:3].mean(), c.min(), c[-3:].mean(), c.max(), np.argmin(c) / POINTS]])


def voiced_seconds(t, f, start=None, end=None):
    g = voiced_span(t, f, start, end)
    return 0.0 if g is None else float(t[g[-1]] - t[g[0]])


def syllable_features(curves, secs, i):
    """Признаки слога вместе с соседом: в слове тон читается относительно него (низкий третий после высокого первого)."""
    own = features(curves[i])
    if len(curves) == 1:
        return own
    j = i - 1 if i else 1
    n = curves[j]
    if n is None:
        return np.concatenate([own, [0.5, own[0], own[0], 0.0]])
    near = n[-3:].mean() if i else n[:3].mean()
    return np.concatenate([own, [secs[i] / max(1e-3, secs[i] + secs[j]), n.mean(), near, curves[i].mean() - n.mean()]])


class ToneJudge:
    """LDA с общей ковариацией: мало параметров, не переобучается, считает вероятности. Отдельно по месту слога."""

    def __init__(self, params=None):
        self.p = params or {}

    def fit(self, X, y, where):
        for w in sorted(set(where)):
            m = np.array([k == w for k in where])
            A, b = X[m], y[m]
            classes = sorted(set(b.tolist()))
            mu = np.stack([A[b == c].mean(0) for c in classes])
            R = np.concatenate([A[b == c] - A[b == c].mean(0) for c in classes])
            S = R.T @ R / len(R)
            S = S * 0.95 + np.diag(np.diag(S)) * 0.05 + np.eye(len(S)) * 1e-5
            self.p[w] = {"classes": classes, "mu": mu.tolist(), "inv": np.linalg.inv(S).tolist()}
        return self

    def proba(self, feat, where="single", only=None):
        """only — из каких тонов выбирать: если требуется полный тон, нейтральный в соперники не берётся."""
        q = self.p[where]
        mu, inv = np.array(q["mu"]), np.array(q["inv"])
        d = feat - mu
        s = -0.5 * np.einsum("ij,jk,ik->i", d, inv, d)
        if only:
            s = np.where(np.isin(q["classes"], only), s, -np.inf)
        e = np.exp(s - s.max())
        return dict(zip(q["classes"], (e / e.sum()).tolist()))


def distance(a, b):
    """Расстояние до контура диктора: форма (без уровня) важнее уровня, уровень тоже учитывается."""
    shape = np.sqrt(np.mean(((a - a.mean()) - (b - b.mean())) ** 2))
    return float(shape + 0.5 * abs(a.mean() - b.mean()))


# ---- Границы слогов: перенос с диктора на ученика -------------------------------------------


def speech_span(x, sr=16000):
    """Где в записи речь, в секундах.

    Ядро — громкие участки с голосом (есть высота) длиннее 60 мс: щелчок клавиши короче, а гул и шум без высоты.
    От ядра края расширяются, пока звук слышен над шумом: так не теряются глухие x, sh, t в начале слога."""
    n = int(sr * STEP)
    e = np.sqrt((x[: len(x) // n * n].reshape(-1, n) ** 2).mean(1) + 1e-12)
    e = 20 * np.log10(np.convolve(e, np.ones(3) / 3, "same") + 1e-9)
    t, f = pitch(x, sr)
    if not len(t) or not (f > 0).any():
        return 0.0, len(x) / sr
    voiced = np.interp((np.arange(len(e)) + 0.5) * STEP, t, (f > 0).astype(float)) > 0.5
    top = np.percentile(e[voiced], 90) if voiced.any() else e.max()
    core = np.flatnonzero(voiced & (e > top - 18))
    if not len(core):
        return 0.0, len(x) / sr
    runs = [g for g in np.split(core, np.flatnonzero(np.diff(core) > 3) + 1) if len(g) >= 6]
    if not runs:
        return 0.0, len(x) / sr
    a, b = runs[0][0], runs[-1][-1]
    quiet = np.concatenate([e[: max(0, a - 25)], e[b + 25 :]])
    floor = max(top - 32, (np.percentile(quiet, 75) + 6) if len(quiet) > 10 else -200)
    lo, hi = max(0, a - 25), min(len(e) - 1, b + 15)  # согласная перед гласной не длиннее четверти секунды
    while a > lo and e[a - 1] > floor:
        a -= 1
    while b < hi and e[b + 1] > floor:
        b += 1
    return a * STEP, (b + 1) * STEP


def frames(x, a, b, sr=16000):
    """MFCC, их изменение и громкость на отрезке речи; нормировка по говорящему."""
    y = x[max(0, int((a - 0.02) * sr)) : int((b + 0.02) * sr)]
    m = parselmouth.Sound(y, sr).to_mfcc(number_of_coefficients=12, window_length=0.025, time_step=STEP)
    f = m.to_array()
    d = np.gradient(f, axis=1)
    z = lambda q: (q - q.mean(1, keepdims=True)) / (q.std(1, keepdims=True) + 1e-6)
    return m.xs() + max(0.0, a - 0.02), np.concatenate([z(f), 0.5 * z(d)]).T


def transfer_bounds(ref_x, usr_x, bounds):
    """Границы слогов диктора (секунды) → границы в записи ученика через DTW.

    Обе записи сначала обрезаются до речи и сопоставляются от начала до конца. Прежний вариант позволял
    бесплатно пропустить края и на другом голосе терял первый или последний слог."""
    ra, rb = speech_span(ref_x)
    ra, rb = max(ra, bounds[0][0] - 0.08), min(rb, bounds[-1][1] + 0.05)
    ua, ub = speech_span(usr_x)
    tr, A = frames(ref_x, ra, rb)
    tu, B = frames(usr_x, ua, ub)
    C = cdist(A, B, "euclidean") / np.sqrt(A.shape[1])
    n, m = C.shape
    D = np.full((n + 1, m + 1), np.inf)
    D[0, 0] = 0
    for i in range(1, n + 1):
        row, prev, c = D[i], D[i - 1], C[i - 1]
        for j in range(1, m + 1):
            row[j] = min(prev[j - 1] + 1.5 * c[j - 1], prev[j] + c[j - 1], row[j - 1] + c[j - 1])
    i, j, hit = n, m, {}
    while i > 0 and j > 0:
        hit.setdefault(i - 1, []).append(j - 1)
        k = int(np.argmin([D[i - 1, j - 1] + 1.5 * C[i - 1, j - 1], D[i - 1, j] + C[i - 1, j - 1], D[i, j - 1] + C[i - 1, j - 1]]))
        i, j = (i - 1, j - 1) if k == 0 else (i - 1, j) if k == 1 else (i, j - 1)
    at = lambda s: float(tu[int(np.mean(hit.get(int(np.argmin(abs(tr - s))), [0])))])
    cuts = [ua] + [at(bounds[q][0]) for q in range(1, len(bounds))] + [ub]
    return [(cuts[q], max(cuts[q] + 0.02, cuts[q + 1])) for q in range(len(bounds))]


def trim(x, sr=16000, db=-40):
    """Срезает тишину по краям, оставляя по 60 мс."""
    n = int(sr * 0.02)
    if len(x) < n * 4 or not np.any(x):
        return x
    e = np.sqrt(np.convolve(x**2, np.ones(n) / n, "same"))
    on = np.flatnonzero(e > e.max() * 10 ** (db / 20))
    a, b = max(0, on[0] - int(sr * 0.06)), min(len(x), on[-1] + int(sr * 0.06))
    return x[a:b]
