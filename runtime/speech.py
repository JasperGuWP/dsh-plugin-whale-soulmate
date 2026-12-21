"""Local, stdin-only speech adapter. No microphone, files or network for user media."""
import base64
import json
import re
from opencc import OpenCC
import sys
import tempfile
from pathlib import Path

import numpy as np
import sherpa_onnx as sherpa

root = Path(sys.prefix).parent
asr = tts = last_voice = None
simplify = OpenCC("t2s")


def kokoro(req):
    global tts, last_voice
    d = root / "kokoro-int8-multi-lang-v1_1"
    first, second, mix = req["sid"], req["second"], req["mix"]
    key = ("kokoro", first, second, mix) if mix else ("kokoro",)
    if not tts or last_voice != key:
        path = d / "voices.bin"
        with tempfile.TemporaryDirectory() as tmp:
            if mix:
                bank = np.memmap(path, dtype="<f4", mode="r", shape=(103,510,256))
                path = Path(tmp) / "blend.bin"
                # sherpa checks the complete bank size. Only slot zero is used.
                (bank[first]*(1-mix) + bank[second]*mix).astype("<f4").tofile(path)
                with path.open("r+b") as stream:
                    stream.truncate(bank.nbytes)
            model = sherpa.OfflineTtsKokoroModelConfig(
                model=str(d / "model.int8.onnx"), voices=str(path), tokens=str(d / "tokens.txt"),
                data_dir=str(d / "espeak-ng-data"), dict_dir=str(d / "dict"),
                lexicon=",".join(str(d / f) for f in ("lexicon-zh.txt","lexicon-us-en.txt")))
            config = sherpa.OfflineTtsConfig(
                model=sherpa.OfflineTtsModelConfig(kokoro=model, num_threads=3),
                rule_fsts=",".join(str(d / f) for f in ("phone-zh.fst","date-zh.fst","number-zh.fst")))
            tts = sherpa.OfflineTts(config)
            last_voice = key
    return tts.generate(req["text"], sid=0 if mix else first, speed=req["speed"])


def run(req):
    global asr, tts, last_voice
    if req["kind"] == "asr":
        pcm = np.frombuffer(base64.b64decode(req["pcm"], validate=True), dtype="<i2")
        if len(pcm) < 1600 or np.max(np.abs(pcm.astype(np.int32))) < 240:
            return {"text": ""}
        if not asr:
            d = root / "sherpa-onnx-whisper-base"
            asr = sherpa.OfflineRecognizer.from_whisper(
                encoder=str(d / "base-encoder.int8.onnx"),
                decoder=str(d / "base-decoder.int8.onnx"),
                tokens=str(d / "base-tokens.txt"), language="zh", num_threads=3)
        stream = asr.create_stream()
        stream.accept_waveform(16000, np.pad(pcm.astype(np.float32) / 32768, (4000, 8000)))
        asr.decode_stream(stream)
        text = simplify.convert(stream.result.text.strip())
        return {"text": "" if re.search(r"(.{1,5})\1{5,}", text) else text}
    voice = req.get("voice")
    if voice == "auto":
        voice = "xiao_ya"
    if voice == "kokoro":
        return encode(kokoro(req))
    piper = voice in ("xiao_ya", "chaowen")
    name = f"zh_CN-{voice}-medium" if piper else "aishell3"
    if not tts or last_voice != name:
        d = root / (f"vits-piper-{name}" if piper else "vits-zh-aishell3")
        vits = sherpa.OfflineTtsVitsModelConfig(
            model=str(d / (name + ".onnx" if piper else "vits-aishell3.onnx")),
            lexicon=str(d / "lexicon.txt"), tokens=str(d / "tokens.txt"))
        config = sherpa.OfflineTtsConfig(
            model=sherpa.OfflineTtsModelConfig(vits=vits, num_threads=3),
            rule_fsts=",".join(str(d / f) for f in ("phone.fst","date.fst","number.fst")))
        tts = sherpa.OfflineTts(config)
        last_voice = name
    sid = min(req["sid"], tts.num_speakers - 1)
    audio = tts.generate(req["text"], sid=sid, speed=req["speed"])
    return encode(audio)


def encode(audio):
    pcm = (np.clip(audio.samples, -1, 1) * 32767).astype("<i2")
    if not len(pcm):
        raise ValueError("empty")
    return {"pcm": base64.b64encode(pcm).decode(), "rate": audio.sample_rate,
            "speakers": tts.num_speakers}


for line in sys.stdin.buffer:
    try:
        print(json.dumps(run(json.loads(line))), flush=True)
    except Exception:
        print('{"error":true}', flush=True)
