"""Проба 0.1: один и тот же стенд для всех моделей озвучки.

python bench.py <движок> [--threads 6] [--limit N] [--voices v1,v2]

Каждый движок запускается отдельным процессом, чтобы память одной модели не попала в замер другой.
Пишет WAV в <DATA>/probes/tts/<движок>/<голос>/pNN.wav и цифры в result.json рядом.
Скорость считается как RTF = время синтеза / длительность звука: меньше 1 — быстрее реального времени.
Тишина по краям в длительность не входит: иначе модель, которая добавляет паузы, выглядела бы быстрее.
"""

import argparse
import json
import os
import sys
import threading
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATA = Path(os.environ.get("CHINESE_COURSE_DATA", r"D:\chinese-course-data"))
MODELS = DATA / "models"
sys.stdout.reconfigure(encoding="utf-8")

ap = argparse.ArgumentParser()
ap.add_argument("engine")
ap.add_argument("--threads", type=int, default=6)
ap.add_argument("--limit", type=int, default=0)
ap.add_argument("--voices", default="")
ap.add_argument("--tag", default="")
ap.add_argument("--set", default="phrases", choices=["phrases", "tones"], help="tones — одиночные слоги для проверки анализа тонов")
args = ap.parse_args()

os.environ["OMP_NUM_THREADS"] = str(args.threads)
os.environ.setdefault("HF_HOME", str(DATA / "hf"))
os.environ["HF_HUB_OFFLINE"] = "1"

import numpy as np  # noqa: E402
import psutil  # noqa: E402
import soundfile as sf  # noqa: E402


class PeakMemory:
    """Пиковая рабочая память процесса (Windows ведёт её сама: peak_wset)."""

    def __init__(self):
        self.p = psutil.Process()

    def mb(self):
        m = self.p.memory_info()
        return round(getattr(m, "peak_wset", m.rss) / 2**20)


def power():
    """Питание влияет на частоту процессора: без этой пометки цифры от батареи нельзя сравнивать с цифрами от сети."""
    b = psutil.sensors_battery()
    return {"plugged": bool(b.power_plugged), "percent": b.percent} if b else {"plugged": True}


def dir_size_mb(*paths):
    n = 0
    for p in paths:
        p = Path(p)
        n += sum(f.stat().st_size for f in p.rglob("*") if f.is_file() and ".cache" not in f.parts) if p.is_dir() else p.stat().st_size
    return round(n / 1e6)


# ---- Движки: каждый возвращает (say(text, voice) -> (samples, rate), голоса, файлы модели) -------


def kokoro():
    import torch

    torch.set_num_threads(args.threads)
    from kokoro import KModel, KPipeline

    d = MODELS / "kokoro-v1.1-zh"
    model = KModel(repo_id="hexgrad/Kokoro-82M-v1.1-zh", config=str(d / "config.json"), model=str(d / "kokoro-v1_1-zh.pth")).eval()
    # Авторы модели советуют замедлять длинные фразы: без этого v1.1-zh торопится.
    def speed(n):
        return 1.1 if n <= 83 else max(0.8, 1.1 - (n - 83) / 500)

    pipe = KPipeline(lang_code="z", repo_id="hexgrad/Kokoro-82M-v1.1-zh", model=model)
    packs = {}

    def say(text, voice):
        if voice not in packs:
            packs[voice] = torch.load(d / "voices" / f"{voice}.pt", weights_only=True)
        parts = [r.audio.numpy() for r in pipe(text, voice=packs[voice], speed=speed)]
        return np.concatenate(parts), 24000

    return say, ["zf_001", "zm_010"], [d / "kokoro-v1_1-zh.pth"]


def qwen(name):
    import torch

    torch.set_num_threads(args.threads)
    from qwen_tts import Qwen3TTSModel

    d = MODELS / name
    # На этом процессоре нет AVX512-BF16, поэтому float32: bfloat16 здесь эмулируется и медленнее.
    model = Qwen3TTSModel.from_pretrained(str(d), device_map="cpu", dtype=torch.float32)

    def say(text, voice):
        torch.manual_seed(7)  # модель случайная: фиксируем, чтобы замер повторялся
        wavs, sr = model.generate_custom_voice(text=text, language="Chinese", speaker=voice)
        return np.asarray(wavs[0]), sr

    return say, ["Vivian", "Uncle_Fu"], [d]


def sherpa(kind):
    import sherpa_onnx as so

    if kind == "matcha":
        d = MODELS / "tts-matcha-zh" / "matcha-icefall-zh-baker"
        voc = MODELS / "tts-matcha-zh-voc" / "vocos-22khz-univ.onnx"
        m = so.OfflineTtsModelConfig(
            matcha=so.OfflineTtsMatchaModelConfig(acoustic_model=str(d / "model-steps-3.onnx"), vocoder=str(voc), lexicon=str(d / "lexicon.txt"), tokens=str(d / "tokens.txt")),
            num_threads=args.threads)
        files, voices = [d, voc], ["0"]
    elif kind == "melo":
        d = MODELS / "tts-melo-zh" / "vits-melo-tts-zh_en"
        m = so.OfflineTtsModelConfig(
            vits=so.OfflineTtsVitsModelConfig(model=str(d / "model.onnx"), lexicon=str(d / "lexicon.txt"), tokens=str(d / "tokens.txt")),
            num_threads=args.threads)
        files, voices = [d / "model.onnx"], ["0"]
    else:
        d = next((MODELS / "tts-kokoro-sherpa-int8").iterdir())
        onnx = next(d.glob("model*.onnx"))
        m = so.OfflineTtsModelConfig(
            kokoro=so.OfflineTtsKokoroModelConfig(model=str(onnx), voices=str(d / "voices.bin"), tokens=str(d / "tokens.txt"), data_dir=str(d / "espeak-ng-data"),
                                                  lexicon=f"{d / 'lexicon-us-en.txt'},{d / 'lexicon-zh.txt'}"),
            num_threads=args.threads)
        files, voices = [onnx], ["3", "58"]  # 3 = zf_001, 58 = zm_010: те же голоса, что у Kokoro в Python
    fsts = [str(d / f) for f in ("phone.fst", "date.fst", "number.fst", "phone-zh.fst", "date-zh.fst", "number-zh.fst") if (d / f).exists()]
    cfg = so.OfflineTtsConfig(model=m, rule_fsts=",".join(fsts), max_num_sentences=1)
    assert cfg.validate(), "конфигурация sherpa-onnx не прошла проверку"
    tts = so.OfflineTts(cfg)

    def say(text, voice):
        a = tts.generate(text, sid=int(voice), speed=1.0)
        return np.asarray(a.samples), a.sample_rate

    return say, voices, files


def moss():
    sys.path.insert(0, str(MODELS / "moss-src"))
    from onnx_tts_runtime import OnnxTtsRuntime

    d = MODELS / "moss-nano-onnx"
    rt = OnnxTtsRuntime(model_dir=find_manifest(d), thread_count=args.threads, output_dir=str(DATA / "probes" / "tmp"))

    def say(text, voice):
        # WeTextProcessing (перевод цифр в слова) на Windows не ставится без conda, поэтому цифры модель читает сама.
        r = rt.synthesize(text=text, voice=voice, enable_wetext=False, seed=7)
        return r["waveform"], r["sample_rate"]

    return say, ["Xiaoyu", "Junhao"], [d]


def find_manifest(d):
    return str(next(d.rglob("browser_poc_manifest.json")).parent)


ENGINES = {
    "moss-nano": moss,
    "kokoro": kokoro,
    "qwen0.6b": lambda: qwen("qwen3-tts-0.6b-customvoice"),
    "qwen1.7b": lambda: qwen("qwen3-tts-1.7b-customvoice"),
    "matcha": lambda: sherpa("matcha"),
    "melo": lambda: sherpa("melo"),
    "kokoro-sherpa-int8": lambda: sherpa("kokoro"),
}


def voiced_seconds(x, sr):
    """Длительность без тишины по краям (порог −45 дБ от пика)."""
    a = np.abs(x)
    if not len(a) or a.max() == 0:
        return 0.0
    on = np.flatnonzero(a > a.max() * 10 ** (-45 / 20))
    return float((on[-1] - on[0] + 1) / sr)


def main():
    phrases = json.loads((ROOT / "probes/common/phrases.json").read_text(encoding="utf-8"))["phrases"]
    if args.set == "tones":
        phrases = json.loads((ROOT / "probes/tones/foreign.json").read_text(encoding="utf-8"))
    if args.limit:
        phrases = phrases[: args.limit]
    mem = PeakMemory()
    base = mem.mb()
    t0 = time.perf_counter()
    say, voices, files = ENGINES[args.engine]()
    load_s = time.perf_counter() - t0
    if args.voices:
        voices = args.voices.split(",")
    out = (DATA / "probes" / "tts" if args.set == "phrases" else DATA / "probes" / "tones" / "foreign") / (args.engine + args.tag)
    t0 = time.perf_counter()
    say("你好。", voices[0])  # прогрев: первый вызов всегда медленнее, в замер не входит
    warm_s = time.perf_counter() - t0
    rows = []
    for v in voices:
        (out / v).mkdir(parents=True, exist_ok=True)
        for p in phrases:
            t = time.perf_counter()
            try:
                x, sr = say(p["text"], v)
            except Exception as e:  # ошибка одной фразы не должна терять остальные цифры
                rows.append({"voice": v, "id": p["id"], "error": repr(e)[:300]})
                print(v, p["id"], "ОШИБКА", repr(e)[:200], flush=True)
                continue
            gen = time.perf_counter() - t
            x = np.asarray(x, dtype=np.float32)
            x = x.mean(axis=-1) if x.ndim > 1 else x
            sf.write(out / v / f"{p['id']}.wav", x, sr, subtype="PCM_16")
            sec = voiced_seconds(x, sr)
            rows.append({"voice": v, "id": p["id"], "gen_s": round(gen, 3), "audio_s": round(sec, 3), "total_s": round(len(x) / sr, 3)})
            print(v, p["id"], f"{gen:.2f}s / {sec:.2f}s", p["text"], flush=True)
    ok = [r for r in rows if "error" not in r and r["audio_s"] > 0]
    g, a = sum(r["gen_s"] for r in ok), sum(r["audio_s"] for r in ok)
    rtfs = sorted(r["gen_s"] / r["audio_s"] for r in ok)
    summary = {
        "engine": args.engine, "threads": args.threads, "voices": voices, "phrases": len(phrases), "failed": len(rows) - len(ok),
        "rtf": round(g / a, 3), "rtf_median": round(rtfs[len(rtfs) // 2], 3), "rtf_worst": round(rtfs[-1], 3),
        "gen_median_s": round(sorted(r["gen_s"] for r in ok)[len(ok) // 2], 2),
        "power": power(), "load_s": round(load_s, 1), "warmup_s": round(warm_s, 1), "peak_ram_mb": mem.mb(), "python_base_mb": base, "model_disk_mb": dir_size_mb(*files),
    }
    out.mkdir(parents=True, exist_ok=True)
    (out / "result.json").write_text(json.dumps({"summary": summary, "rows": rows}, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps(summary, ensure_ascii=False))


main()
