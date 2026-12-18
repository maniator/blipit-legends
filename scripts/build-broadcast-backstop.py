"""Backstop Foley from CC0 v1 impacts and original mesh resonances.

Run from the repository root with numpy, soundfile and FFmpeg installed.
See docs/broadcast-assets.md for the recordings' sources and licenses.
"""
from pathlib import Path
import subprocess

import numpy as np
import soundfile as sf


ROOT = Path("public/broadcast/audio/v1")
RATE = 44100


def impact(name, start):
    recording, rate = sf.read(ROOT / f"{name}.mp3")
    assert rate == RATE
    mono = recording.mean(axis=1)[int(start * RATE):]
    return mono / np.max(np.abs(mono))


def render():
    glove = impact("glove", 0.224)
    bat = impact("bat", 0.05)
    t = np.arange(RATE) / RATE
    # A dull strike against tensioned mesh followed by the frame ringing.
    rng = np.random.default_rng(272)
    sound = np.sin(2 * np.pi * 142 * t) * np.exp(-t * 33) * 0.14
    sound[:len(glove)] += glove
    sound[320:320 + len(bat)] += bat * 0.45
    for frequency in (361, 737, 957, 1241, 2550, 2955, 3117, 3582):
        for _ in range(8):
            delay = rng.uniform(0.005, 0.135)
            phase = np.maximum(0, t - delay)
            tone = np.sin(2 * np.pi * frequency * rng.uniform(0.91, 1.09) * phase)
            sound += tone * np.exp(-phase * rng.uniform(14, 51)) * 0.041
    sound += rng.normal(size=len(t)) * np.exp(-t * 16) * 0.077
    return np.float32(sound * (0.67 / np.max(np.abs(sound))))


if __name__ == "__main__":
    subprocess.run([
        "ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(RATE), "-ac", "1",
        "-i", "pipe:0", "-b:a", "96k", "-map_metadata", "-1", str(ROOT / "backstop.mp3"),
    ], check=True, input=render().tobytes())
