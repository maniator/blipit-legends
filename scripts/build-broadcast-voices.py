"""Render the local booth and field calls from reviewed Chatterbox stock takes.

Run from repo root with Python, numpy, SoundFile and FFmpeg. See the asset
inventory for the exact checkpoints, scripts, seeds and local-only process.
"""
import argparse
import json
import subprocess
from pathlib import Path

import numpy as np
import soundfile as sf

RATE = 24000
FIELD = Path("public/broadcast/audio/v1")
BOOTH = Path("public/broadcast/voices/v1")
HERE = Path(__file__).parent


def process(samples, filters="", peak=0.65):
    signal = np.float32(samples).tobytes()
    if filters:
        signal = subprocess.check_output([
            "ffmpeg", "-v", "error", "-threads", "1", "-filter_threads", "1", "-f", "f32le", "-ar", str(RATE), "-ac", "1", "-i",
            "pipe:0", "-af", filters, "-ar", str(RATE), "-ac", "1", "-f", "f32le", "pipe:1"
        ], input=signal)
    sound = np.frombuffer(signal, dtype=np.float32).copy()
    sound[:120] *= np.linspace(0, 1, 120)
    sound[-360:] *= np.linspace(1, 0, 360)
    return sound * (peak / np.max(np.abs(sound)))


def save(path, samples):
    subprocess.run([
        "ffmpeg", "-v", "error", "-threads", "1", "-filter_threads", "1", "-y", "-f", "f32le", "-ar", str(RATE), "-ac", "1",
        "-i", "pipe:0", "-b:a", "64k", "-map_metadata", "-1", str(path),
    ], check=True, input=np.float32(samples).tobytes())


def field(takes):
    def voice(name):
        samples, rate = sf.read(takes / f"{name}.wav")
        assert rate == RATE
        return samples

    # The short umpire calls use the first word of each reviewed longer take.
    call = "asetrate=21900,aresample=24000,highpass=f=200,lowpass=f=4900,aecho=0.78:0.9:44|106|198:0.20|0.13|0.09"
    save(FIELD / "strike.mp3", process(voice("strike")[1680:13200], call))
    save(FIELD / "out.mp3", process(voice("out")[:11040], call))
    save(FIELD / "safe.mp3", process(voice("safe")[960:], call))
    pa = "highpass=f=420,lowpass=f=3300,acompressor=threshold=0.04:ratio=3,aecho=0.72:0.9:58|98|174|263:0.28|0.31|0.21|0.11"
    save(FIELD / "park.mp3", process(voice("park"), pa, 0.56))
    shouts = voice("dugout")
    bed = np.zeros(RATE * 2)
    for offset, pitch, trim in [(0, 1, 1), (3900, 1.15, 0.58), (5400, 0.94, 0.31)]:
        layer = np.interp(np.arange(0, len(shouts), pitch), np.arange(len(shouts)), shouts)
        bed[offset:offset + len(layer)] += layer * trim
    save(FIELD / "dugout.mp3", process(bed, "highpass=f=190,lowpass=f=3200,aecho=0.8:0.9:88:0.21", 0.46))
    anticipation()


def anticipation():
    crowd, rate = sf.read(FIELD / "crowd.mp3")
    if crowd.ndim > 1:
        crowd = crowd.mean(axis=1)
    n = RATE * 2
    swell = np.interp(np.arange(n)*rate/RATE, np.arange(len(crowd)), crowd)
    shape = np.interp(np.arange(n)/RATE, [0, 0.16, 1.2, 1.55, 2], [0, 0.2, 1, 0.7, 0])
    save(FIELD / "anticipation.mp3", process(swell * shape, "highpass=f=170", 0.55))


def booth_takes(takes):
    inventory = json.loads((HERE / "broadcast-voices.json").read_text(encoding="utf-8"))
    rendered = {}
    for name, line in inventory.items():
        if name in {"park", "dugout", "safe", "strike", "out"}:
            continue
        print("Preparing", name, flush=True)
        if "parts" in line:
            # Keep both complete sentences at their reviewed levels. The
            # crowd gets the intervening beat without a second mic handoff.
            first, second = line["parts"]
            pause = np.zeros(round(RATE * line["gapMs"] / 1000))
            rendered[name] = np.concatenate([rendered[first], pause, rendered[second]])
            continue
        samples, sr = sf.read(takes / (name + ".wav"))
        assert sr == RATE
        samples = samples[round(RATE * line.get("startMs", 0) / 1000):]
        if name == "caught":
            # The preceding "three" was indistinct. Keep the second sentence.
            samples = samples[round(RATE * 1.20):]
        if name == "lateSolo":
            # Keep the result only. The flight has already been described.
            samples = samples[round(RATE * 0.80):]
        if name == "lateThreeRun":
            # Shorten the silence after "gone" to fit a full two-mic turn.
            samples = np.concatenate([samples[:round(RATE * 1.14)], samples[round(RATE * 1.23):]])
        active = np.flatnonzero(abs(samples) > 0.007)
        samples = samples[max(0, active[0] - 900):active[-1] + 1500]
        eq = "highpass=f=95,lowpass=f=9400,equalizer=f=2800:t=q:w=1:g=1.5"
        sound = process(samples, eq + ",acompressor=threshold=0.09:ratio=3:attack=6:release=90", 0.7)
        sound *= min(1, 0.115 / np.sqrt(np.mean(sound ** 2)))
        rendered[name] = sound
    return rendered


def booth(takes):
    output = BOOTH / "booth.mp3"
    BOOTH.mkdir(parents=True, exist_ok=True)
    padding = np.zeros(round(RATE * 0.18))
    pieces = [padding]
    index = {}
    offset = len(padding)
    for name, sound in booth_takes(takes).items():
        pieces.extend([sound, padding])
        index[name] = [round(offset / RATE, 5), round(len(sound) / RATE + 0.055, 5)]
        offset += len(sound) + len(padding)
    save(output, np.concatenate(pieces))
    # Two strikes do not imply any previous foul. Cue these three takes
    # on the F of "foul", leaving the original master and other offsets intact.
    for key, cut in {"alive02Alt": .446, "alive12Alt": .408, "alive22Alt": .465}.items():
        start, duration = index[key]
        index[key] = [round(start + cut, 5), round(duration - cut, 5)]
    index_path = Path("src/features/gameplay/broadcast/commentary/voiceIndex.ts")
    index_path.write_text(
        "// Generated by scripts/build-broadcast-voices.py. Times in seconds.\n"
        f"export const BOOTH_BYTES = {output.stat().st_size};\n"
        f"export const BOOTH_CLIPS = {json.dumps(index, indent=2)} as const;\n"
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("takes", type=Path, nargs="?")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--anticipation-only", action="store_true")
    mode.add_argument("--booth-only", action="store_true")
    args = parser.parse_args()
    if args.anticipation_only:
        anticipation()
    elif args.takes:
        if not args.booth_only:
            field(args.takes)
        booth(args.takes)
    else:
        parser.error("Provide the reviewed takes directory or --anticipation-only")
