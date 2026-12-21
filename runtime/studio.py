"""Offline Qwen3-TTS CustomVoice worker. Keep stdout for the JSON protocol."""
import base64
import json
import os
from pathlib import Path
import sys

wire = sys.stdout
sys.stdout = sys.stderr
os.environ["HF_HUB_OFFLINE"] = "1"
os.environ["TRANSFORMERS_OFFLINE"] = "1"
import numpy as np
import torch
from qwen_tts import Qwen3TTSModel

if not torch.cuda.is_available():
    raise RuntimeError("CUDA unavailable")
root = Path(sys.prefix).parent / "qwen-custom"
if "--check" in sys.argv:
    sys.exit(0)

model = Qwen3TTSModel.from_pretrained(
    str(root), device_map="cuda:0",
    dtype=torch.bfloat16 if torch.cuda.is_bf16_supported() else torch.float16,
    attn_implementation="sdpa",
)


@torch.inference_mode()
def synth(req):
    speed = req["speed"]
    pace = "语速较慢。" if speed < .95 else "语速稍快。" if speed > 1.05 else ""
    wavs, rate = model.generate_custom_voice(
        text=req["text"], language="Chinese", speaker=req["speaker"],
        instruct=req["instruction"] + pace)
    samples = np.asarray(wavs[0]).reshape(-1)
    if not samples.size or not np.isfinite(samples).all():
        raise ValueError("invalid audio")
    pcm = (np.clip(samples, -1, 1) * 32767).astype("<i2")
    return {"pcm": base64.b64encode(pcm).decode(), "rate": int(rate)}


for line in sys.stdin.buffer:
    try:
        print(json.dumps(synth(json.loads(line))), file=wire, flush=True)
    except Exception:
        print('{"error":true}', file=wire, flush=True)
