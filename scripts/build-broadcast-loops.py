"""Rebuild the CC0 atmosphere beds from the pre-loop-edit MP3s (see broadcast-assets.md)."""
import argparse
import subprocess
from pathlib import Path

import numpy as np
import soundfile as sf

RATE = 32000


def rms(data):
    return np.sqrt(np.mean(data ** 2))


def crowd(samples):
    # Exclude the foreground conversations. Vary distance and cadence by
    # overlapping several groups instead of repeating one spectator's voice.
    rng = np.random.default_rng(272)
    hop = RATE
    mix = np.zeros(24 * hop)
    x = np.arange(hop * 2)
    window = np.sin(np.pi * x / (2 * hop))
    for group in range(3):
        for slot in range(24):
            start = rng.uniform(1.7, 5.6) if (slot + group) % 2 else rng.uniform(10.4, 17.2)
            source = start * RATE + x * rng.uniform(0.93, 1.07)
            take = np.interp(source, np.arange(len(samples)), samples)
            index = (slot * hop + group * hop // 3 + x) % len(mix)
            mix[index] += take * window
    return mix


def wind(samples):
    # Move the join into steady wind. Match the tail to the head using
    # a stereo-preserving equal-power overlap, then rotate past the overlap.
    body = samples[RATE:-RATE]
    n = RATE
    angle = np.linspace(0, np.pi / 2, n)[:, None]
    blend = body[-n:] * np.cos(angle) + body[:n] * np.sin(angle)
    return np.concatenate([body[n:-n], blend])


def render(source, output, name, transform, channels, bitrate):
    samples, rate = sf.read(source / name)
    if rate != RATE or samples.ndim != channels or len(samples) < 20 * RATE:
        raise ValueError(f"Unexpected source for {name}")
    mix = transform(samples)
    mix *= min(rms(samples) / rms(mix), 0.89 / np.max(np.abs(mix)))
    subprocess.run([
        "ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(RATE),
        "-ac", str(channels), "-i", "pipe:0", "-b:a", bitrate, "-map_metadata", "-1",
        str(output / name),
    ], check=True, input=np.float32(mix).tobytes())
    encoded, _ = sf.read(output / name)
    # Detect the original near-silent join after decoding the actual MP3.
    edge = np.concatenate([encoded[-RATE // 10:], encoded[:RATE // 10]])
    join = 20 * np.log10(rms(edge) / rms(encoded))
    print(f"{name}: {len(encoded) / RATE:.2f}s, join {join:+.2f} dB relative to bed")
    if abs(join) > 3 or np.max(np.abs(encoded)) >= 1:
        raise ValueError(f"Check the boundary or peaks in {name}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    if args.source.resolve() == args.output.resolve():
        parser.error("Use a separate directory for the two original recordings")
    args.output.mkdir(parents=True, exist_ok=True)
    render(args.source, args.output, "crowd.mp3", crowd, 1, "48k")
    render(args.source, args.output, "stadium.mp3", wind, 2, "64k")
