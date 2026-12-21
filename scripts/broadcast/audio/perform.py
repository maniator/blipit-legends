"""python perform.py <model dir> <cache dir> - renders cache/performances.json. See README.md."""

import json
import os
import sys
import time

os.environ.setdefault("TQDM_DISABLE", "1")

import librosa
import numpy as np
import torch
from voxcpm import VoxCPM

RATE = 24000

model_dir, cache_dir = sys.argv[1:3]
model = VoxCPM.from_pretrained(model_dir, load_denoiser=False, optimize=False)
with open(os.path.join(cache_dir, "performances.json")) as handle:
    jobs = [job for job in json.load(handle) if not os.path.exists(job["file"])]

for done, job in enumerate(jobs):
    began = time.time()
    torch.manual_seed(31 + job["take"])
    np.random.seed(job["take"])
    wave = model.generate(
        text=job["text"],
        reference_wav_path=job["reference"],
        cfg_value=2.0,
        inference_timesteps=10,
        # A line that has not ended after about 14 seconds never will.
        max_len=90,
    )
    wave = librosa.resample(wave, orig_sr=model.tts_model.sample_rate, target_sr=RATE)
    wave.astype("float32").tofile(job["file"] + ".part")
    os.replace(job["file"] + ".part", job["file"])
    spent = time.time() - began
    print(f"{done + 1}/{len(jobs)} {job['name']} take {job['take']}: {spent:.0f} s", flush=True)
