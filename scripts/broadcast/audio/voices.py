"""python voices.py <model dir> <cache dir> [batch] - renders cache/jobs.json. See README.md."""

import json
import os
import sys
import time

import torch
from qwen_tts import Qwen3TTSModel

model_dir, cache_dir = sys.argv[1:3]
batch = int(sys.argv[3]) if len(sys.argv) > 3 else 6
model = Qwen3TTSModel.from_pretrained(
    model_dir, device_map="cpu", dtype=torch.bfloat16, attn_implementation="sdpa"
)
with open(os.path.join(cache_dir, "jobs.json")) as handle:
    jobs = [job for job in json.load(handle) if not os.path.exists(job["file"])]

# One seed covers a batch, so only lines with the same take number share one.
groups = []
for job in jobs:
    if groups and len(groups[-1]) < batch and groups[-1][0]["take"] == job["take"]:
        groups[-1].append(job)
    else:
        groups.append([job])
for done, group in enumerate(groups):
    began = time.time()
    torch.manual_seed(100 + group[0]["take"])
    waves, rate = model.generate_voice_design(
        text=[job["text"] for job in group],
        language=["English"] * len(group),
        instruct=[job["voice"] for job in group],
        max_new_tokens=450,
    )
    assert rate == 24000
    for job, wave in zip(group, waves):
        wave.astype("float32").tofile(job["file"] + ".part")
        os.replace(job["file"] + ".part", job["file"])
    seconds = sum(len(wave) for wave in waves) / rate
    print(f"{done + 1}/{len(groups)} {seconds:.1f} s in {time.time() - began:.0f} s", flush=True)
