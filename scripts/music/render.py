"""Plays score.py with recorded instruments and mixes it in a concert hall.

usage: render.py <VSCO-2-CE, branch SFZ> <sfizz_render> <organ_render> <out.wav>
"""

import hashlib
import os
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor

import mido
import numpy as np
import soundfile as sf
from scipy.signal import butter, fftconvolve, resample_poly, sosfilt

from score import END, ORGAN, PARTS, t_of

SAMPLES, SFIZZ, ORGAN_RENDER, OUT = sys.argv[1:5]
SAMPLES = SAMPLES.rstrip("/") + "/"
WORK = tempfile.mkdtemp() + "/"
SR = 44100
# recording, left to right (-1 to 1), level in dB, share of the hall
INSTRUMENTS = dict(
    vln=("ViolinEnsSusVib", -0.45, 0.5, 0.30),
    vln2=("ViolinEnsSusVib", -0.25, -4.5, 0.34),
    vspic=("ViolinEnsSpic", -0.4, -9, 0.3),
    viola=("ViolaEnsSusVib", 0.12, -7, 0.32),
    vaspic=("ViolaEnsSpic", 0.15, -11, 0.3),
    cello=("CelloEnsSusVib", 0.35, -6, 0.28),
    cello2=("CelloEnsSusVib", 0.28, -3.5, 0.28),
    bass=("ContrabassSusVB", 0.45, -4.5, 0.25),
    horn=("FHornSus", -0.3, -4, 0.5),
    horn2=("FHornSus", -0.18, -6, 0.5),
    tpt=("TrumpetSus", 0.15, 0.8, 0.36),
    tpt2=("TrumpetSus", 0.32, -5, 0.38),
    tbn=("TromboneSus", 0.38, -5.5, 0.4),
    tuba=("TubaSus", 0.25, -6, 0.38),
    flute=("FluteSusVib", -0.08, -9, 0.4),
    picc=("PiccoloSus", -0.05, -13, 0.4),
    harp=("Harp", -0.55, -9, 0.35),
    glock=("Glockenspiel", -0.35, -15, 0.4),
    bell=("TubularBells", -0.4, -13, 0.5),
    timp=("Timpani", 0.05, -2.5, 0.42),
    timproll=("TimpaniRolls", 0.05, -4.5, 0.42),
    snare=("GM-StylePerc", 0.1, -13, 0.42),
    bd=("GM-StylePerc", 0, -5, 0.4),
    cym=("GM-StylePerc", -0.1, -8, 0.42),
)
PERC = {"snare", "bd", "cym", "timp", "timproll", "glock", "bell", "harp"}


def render(sfz, evs, out):
    """Plays (start, length, pitch, strength) events, in seconds, with one recorded instrument."""
    m = mido.MidiFile(ticks_per_beat=1000)
    t = mido.MidiTrack()
    m.tracks.append(t)
    t.append(mido.MetaMessage("set_tempo", tempo=1000000))
    e = []
    for a, d, n, v in evs:
        e += [(round(a * 1000), 1, n, v), (round((a + d) * 1000), 0, n, 0)]
    e.sort()
    now = 0
    for a, on, n, v in e:
        t.append(
            mido.Message("note_on" if on else "note_off", note=n, velocity=v, time=max(0, a - now))
        )
        now = max(now, a)
    t.append(mido.MetaMessage("end_of_track", time=9000))
    m.save(out + ".mid")
    subprocess.run(
        [
            SFIZZ,
            "--sfz",
            SAMPLES + sfz + ".sfz",
            "--midi",
            out + ".mid",
            "--wav",
            out + ".wav",
            "-s",
            str(SR),
            "--float",
            "--use-eot",
        ],
        capture_output=True,
        check=True,
    )
    x, _ = sf.read(out + ".wav", always_2d=True, dtype="float32")
    os.remove(out + ".wav")
    return x


LENGTH = int((t_of(END) + 6) * SR)


def pitch_job(a):
    part, n = a
    f, _, _, _ = INSTRUMENTS[part]
    ns = [x for x in PARTS[part] if x[2] == n]
    # measure this note alone, so uneven samples come out even and late attacks start early
    v = int(np.median([x[3] for x in ns]))
    q = render(f, [(0, 2.5, n, min(127, v))], WORK + f"{part}_{n}_p").mean(1)
    e = np.sqrt(np.convolve(q**2, np.ones(882) / 882, "same"))
    pk = np.percentile(e[: SR * 2], 92)
    if pk < 1e-6:
        print("SILENT", part, n)
        return part, n, None, 0
    lead = 0 if part in PERC else min(0.11, np.argmax(e > pk * 0.45) / SR)
    return part, n, (ns, lead), pk


jobs = [(p, n) for p in PARTS for n in sorted({x[2] for x in PARTS[p]})]
with ThreadPoolExecutor(4) as ex:
    meas = list(ex.map(pitch_job, jobs))
ref = {p: np.exp(np.mean([np.log(m[3]) for m in meas if m[0] == p and m[3]])) for p in PARTS}


def part_job(m):
    part, n, d, pk = m
    if d is None:
        return part, None
    ns, lead = d
    r = np.random.default_rng(int(hashlib.md5(f"{part}{n}".encode()).hexdigest()[:8], 16))
    ev = []
    for b, dur, nn, v in sorted(ns):
        a = t_of(b) + r.normal(0, 0.004 if part in PERC else 0.009)
        z = t_of(b + dur) + (0.03 if part not in PERC and dur >= 0.9 else 0)
        ev.append((max(0, a - lead), z - a, n, int(np.clip(v + r.integers(-4, 5), 1, 127))))
    x = render(INSTRUMENTS[part][0], ev, WORK + f"{part}_{n}")
    fix = 1 if part in ("snare", "bd", "cym") else (ref[part] / pk) ** 0.8
    y = np.zeros((LENGTH, 2), "float32")
    k = min(LENGTH, len(x))
    y[:k] = x[:k] * fix
    return part, y


stem = {}
with ThreadPoolExecutor(4) as ex:
    for p, y in ex.map(part_job, meas):
        if y is not None:
            stem[p] = stem.get(p, 0) + y
# ---- organ ----
ev = [
    (0, "F swellpedal1 118"),
    (0, "D 0 888800008"),
    (0, "D 1 888000000"),
    (0, "F vibrato.knob 127"),
    (0, "F vibrato.routing 80"),
    (0, "F rotary.speed-preset 127"),
]
for b, d, n in ORGAN:
    ev += [(t_of(b), f"M 144 {n} 100"), (t_of(b + d), f"M 128 {n} 0")]
ev.sort(key=lambda e: (e[0], "M 144" in e[1]))
open(WORK + "org.txt", "w").write("".join(f"{a:.5f} {s}\n" for a, s in ev))
subprocess.run(
    [ORGAN_RENDER, WORK + "org.txt", WORK + "org.wav", str(LENGTH / SR)],
    check=True,
    capture_output=True,
)
o, _ = sf.read(WORK + "org.wav", always_2d=True, dtype="float32")
o = resample_poly(o, 147, 160, axis=0)[:LENGTH]
o = (
    np.pad(o, ((0, LENGTH - len(o)), (0, 0))).mean(1, keepdims=True) * 0.7
    + np.pad(o, ((0, LENGTH - len(o)), (0, 0))) * 0.3
)
stem["org"] = o.astype("float32")
INSTRUMENTS["org"] = ("", 0.0, -10.5, 0.5)


# ---- mix ----
def lvl(x):
    m = (x**2).mean(1)
    w = SR // 5
    e = m[: len(m) // w * w].reshape(-1, w).mean(1)
    e = e[e > e.max() * 0.02]
    return np.sqrt(e.mean())


# hall: early reflections plus a 2.3 s tail that darkens as it decays
tail = int(3 * SR)
t = np.arange(tail) / SR
ir = np.zeros((tail, 2))
for c in (0, 1):
    r = np.random.default_rng(40 + c)
    for lo, hi, rt, g0 in (
        (90, 400, 2.4, 1),
        (400, 1500, 2.3, 1),
        (1500, 4500, 1.7, 0.8),
        (4500, 11000, 0.9, 0.5),
    ):
        ir[:, c] += (
            sosfilt(butter(2, [lo, hi], "band", fs=SR, output="sos"), r.normal(size=tail))
            * np.exp(-6.9 * t / rt)
            * g0
        )
    ir[:, c] *= np.clip((t - 0.022) / 0.03, 0, 1)
    for _ in range(14):
        ir[int(r.uniform(0.012, 0.075) * SR), c] += r.choice([-1, 1]) * r.uniform(1.5, 4)
ir /= np.sqrt((ir**2).sum(0))
dry = np.zeros((LENGTH, 2))
wet = np.zeros((LENGTH, 2))
# overall shape of the piece, dB
bp = np.interp(
    np.arange(LENGTH) / SR,
    [t_of(x) for x in (0, 8, 12, 16, 32, 48, 64, 76, 80, 96, 112, 120, 130)],
    [-3, -1, 1, -3, -1.5, -3, -1.5, 0.5, 0, 1, 1.2, 1.5, 1.5],
)
shape = 10 ** (bp / 20)[:, None]
for p, x in stem.items():
    _, pan, db, dist = INSTRUMENTS[p]
    x = x / lvl(x) * 10 ** (db / 20)
    m = x.mean(1)
    w = 0.45
    a = (pan + 1) * np.pi / 4
    y = (
        np.stack(
            [(m * (1 - w) + x[:, 0] * w) * np.cos(a), (m * (1 - w) + x[:, 1] * w) * np.sin(a)], 1
        )
        * 1.41
    )
    if p in (
        "tpt",
        "tpt2",
        "horn",
        "horn2",
        "vln",
        "vln2",
    ):  # second desk: same line a few cents and milliseconds apart
        i = np.arange(LENGTH) / SR
        q = (i - 0.017 - 0.0009 * np.sin(2 * np.pi * 0.37 * i)) * SR
        y = (
            y * 0.8
            + np.stack([np.interp(q, np.arange(LENGTH), y[:, 1 - c]) for c in (0, 1)], 1) * 0.45
        )
    y = y * shape
    dry += y * (1 - dist * 0.45)
    wet += y * dist
hall = np.stack([fftconvolve(wet[:, c], ir[:, c])[:LENGTH] for c in (0, 1)], 1)
x = dry + hall * 0.85
x = sosfilt(butter(2, 32, "high", fs=SR, output="sos"), x, axis=0)
# gentle glue compression, then soft peak limit
e = np.sqrt(fftconvolve((x**2).mean(1), np.ones(4410) / 4410, "same").clip(1e-12))
th = np.percentile(e, 70)
gr = np.minimum(1, (e / th) ** -0.33)
x *= gr[:, None]
pk = np.percentile(abs(x), 99.95)
x = np.tanh(x / pk * 0.75) / np.tanh(1.1)
f = np.ones(LENGTH)
k = int(1.5 * SR)
f[-k:] = np.linspace(1, 0, k)
x *= f[:, None]
sf.write(OUT, x * 0.9, SR, subtype="FLOAT")
print("seconds", LENGTH / SR)
