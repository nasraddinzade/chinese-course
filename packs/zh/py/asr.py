"""Распознаватели проб 0.1 и 0.2 (sherpa-onnx, CPU) под одним интерфейсом: rec(samples16k) -> текст или слоги."""

import os
from pathlib import Path

import numpy as np

from pinyin import merge_erhua, syl

DATA = Path(os.environ.get("CHINESE_COURSE_DATA") or Path(__file__).resolve().parents[4] / "chinese-course-data")
M = DATA / "models"


def _one(folder, pattern):
    hits = sorted(Path(folder).rglob(pattern))
    if not hits:
        raise FileNotFoundError(f"{folder}: нет {pattern}")
    return str(hits[0])


def _pad(x, sec=0.3):
    z = np.zeros(int(16000 * sec), dtype=np.float32)
    return np.concatenate([z, np.asarray(x, dtype=np.float32), z])


class SenseVoice:
    name, title = "sensevoice", "SenseVoice-Small int8"

    def __init__(self, threads=4):
        import sherpa_onnx as so

        d = M / "asr-sensevoice-int8"
        self.r = so.OfflineRecognizer.from_sense_voice(model=_one(d, "model.int8.onnx"), tokens=_one(d, "tokens.txt"), num_threads=threads, language="zh", use_itn=False)

    def __call__(self, x):
        s = self.r.create_stream()
        s.accept_waveform(16000, _pad(x))
        self.r.decode_stream(s)
        return s.result.text.strip()


class FunAsrNano:
    name, title = "funasr-nano", "Fun-ASR-Nano int8"

    def __init__(self, threads=4):
        import sherpa_onnx as so

        d = M / "asr-funasr-nano-int8"
        tok = next(p for p in d.iterdir() if p.is_dir() and p.name.startswith("Qwen"))
        self.r = so.OfflineRecognizer.from_funasr_nano(encoder_adaptor=_one(d, "encoder_adaptor*.onnx"), llm=_one(d, "llm*.onnx"), embedding=_one(d, "embedding*.onnx"), tokenizer=str(tok), num_threads=threads)

    __call__ = SenseVoice.__call__


class Zipformer:
    name, title = "zipformer", "Streaming Zipformer zh int8"

    def __init__(self, threads=4):
        import sherpa_onnx as so

        d = M / "asr-zipformer-zh-int8"
        self.r = so.OnlineRecognizer.from_transducer(tokens=_one(d, "tokens.txt"), encoder=_one(d, "encoder*.onnx"), decoder=_one(d, "decoder*.onnx"), joiner=_one(d, "joiner*.onnx"), num_threads=threads, decoding_method="greedy_search")

    def raw(self, x):
        s = self.r.create_stream()
        s.accept_waveform(16000, _pad(x, 0.4))
        s.accept_waveform(16000, np.zeros(16000, dtype=np.float32))
        s.input_finished()
        while self.r.is_ready(s):
            self.r.decode_stream(s)
        return s

    def __call__(self, x):
        return self.r.get_result(self.raw(x)).strip()


class ToneZipformer(Zipformer):
    """Маленькая модель поиска ключевых фраз WeNetSpeech: её единицы — инициали и финали С ТОНОМ, а не иероглифы.

    Языковой модели и словаря в ней нет, поэтому она не «догадывается», что 银行 читается háng,
    а пишет то, что слышит. Для проверки многозначных иероглифов это важнее общей точности.
    """

    name, title = "pinyin", "Zipformer 3.3M, пиньинь с тонами"

    def __init__(self, threads=2, folder="pinyin-kws-wenet"):
        import sherpa_onnx as so

        d = M / folder

        def pick(part):  # точность важнее: берём fp32 и самый длинный контекст, int8 только если другого нет
            c = [p for p in d.rglob(f"{part}*.onnx")]
            return str(sorted(c, key=lambda p: ("int8" in p.name, "chunk-16" not in p.name, "epoch-12" not in p.name))[0])

        self.r = so.OnlineRecognizer.from_transducer(tokens=_one(d, "tokens.txt"), encoder=pick("encoder"), decoder=pick("decoder"), joiner=pick("joiner"), num_threads=threads, decoding_method="modified_beam_search", max_active_paths=8)

    def __call__(self, x):
        return self.syllables(self.r.tokens(self.raw(x)))

    @staticmethod
    def syllables(tokens):
        """["n", "ǐ", "h", "ǎo"] → ["ni3", "hao3"]."""
        ini = {"b", "p", "m", "f", "d", "t", "n", "l", "g", "k", "h", "j", "q", "x", "zh", "ch", "sh", "r", "z", "c", "s", "y", "w"}
        out, cur = [], ""
        for t in tokens:
            t = t.strip().lower()
            if not t or t.startswith("<"):
                continue
            if t in ini:
                cur = t
            else:
                out.append(syl(cur + t))
                cur = ""
        return merge_erhua(out)
