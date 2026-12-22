"""A small band and its mixing desk, for songs.py. Every take is the same for the same notes."""

import subprocess
import sys
import tempfile

import mido
import numpy as np
import soundfile as sf
from scipy.signal import butter, fftconvolve, resample_poly, sosfilt

SFIZZ, BANK = sys.argv[4:6]
WORK = tempfile.mkdtemp() + "/"
SR = 44100


def band(lo, hi, x):
    return sosfilt(butter(2, [lo, hi], "band", fs=SR, output="sos"), x, axis=0)


def highpass(hz, x):
    return sosfilt(butter(2, hz, "high", fs=SR, output="sos"), x, axis=0)


def lowpass(hz, x, order):
    return sosfilt(butter(order, hz, "low", fs=SR, output="sos"), x, axis=0)


def peak(hz, q, db, x):
    """Raises or lowers the sound around one frequency."""
    amount = 10 ** (db / 40)
    w = 2 * np.pi * hz / SR
    a = np.sin(w) / 2 / q
    c = np.cos(w)
    b = np.array([1 + a * amount, -2 * c, 1 - a * amount])
    d = np.array([1 + a / amount, -2 * c, 1 - a / amount])
    return sosfilt(np.r_[b, d][None] / d[0], x, axis=0)


def hall():
    """A small room, 0.9 seconds."""
    length = int(1.1 * SR)
    t = np.arange(length) / SR
    sides = []
    for seed in (1, 2):
        noise = np.random.default_rng(seed).normal(size=length)
        sides.append(
            band(200, 6500, noise) * np.exp(-6.9 * t / 0.9) * np.clip((t - 0.012) / 0.01, 0, 1)
        )
    room = np.stack(sides, 1)
    return room / np.sqrt((room**2).sum(0))


class Song:
    def __init__(self, bpm, seconds, seed):
        self.spb = 60 / bpm
        self.N = int(seconds * SR)
        self.r = np.random.default_rng(seed)
        self.mix = np.zeros((self.N, 2))
        self.rev = np.zeros((self.N, 2))

    def play(self, notes, loose=0.006):
        """Turns beats into seconds, as loosely as people play."""
        return [
            (
                max(0, b * self.spb + 0.05 + self.r.normal(0, loose)),
                d * self.spb,
                n,
                int(np.clip(v + self.r.integers(-6, 7), 1, 127)),
            )
            for b, d, n, v in notes
        ]

    def _midi(self, events, path, program=None):
        file = mido.MidiFile(ticks_per_beat=1000)
        track = mido.MidiTrack()
        file.tracks.append(track)
        track.append(mido.MetaMessage("set_tempo", tempo=1000000))
        if program is not None:
            track.append(mido.Message("program_change", program=program))
        keys = []
        for start, length, note, strength in events:
            keys += [
                (round(start * 1000), 1, note, strength),
                (round((start + length) * 1000), 0, note, 0),
            ]
        now = 0
        for at, on, note, strength in sorted(keys):
            track.append(
                mido.Message(
                    "note_on" if on else "note_off", note=note, velocity=strength, time=at - now
                )
            )
            now = at
        track.append(mido.MetaMessage("end_of_track", time=3000))
        file.save(path)

    def _take(self, command):
        subprocess.run(command, check=True, capture_output=True)
        x = sf.read(WORK + "take.wav", always_2d=True)[0][: self.N]
        return np.pad(x, ((0, self.N - len(x)), (0, 0)))

    def sfz(self, instrument, events):
        """Recorded instruments."""
        self._midi(events, WORK + "take.mid")
        return self._take(
            [
                SFIZZ,
                "--sfz",
                instrument,
                "--midi",
                WORK + "take.mid",
                "--wav",
                WORK + "take.wav",
                "-s",
                str(SR),
                "--float",
                "--use-eot",
            ]
        )

    def bank(self, program, events):
        """Bass, keys and one trombone from the MuseScore bank."""
        self._midi(events, WORK + "take.mid", program)
        return self._take(
            [
                "fluidsynth",
                "-ni",
                "-q",
                "-F",
                WORK + "take.wav",
                "-r",
                str(SR),
                "-R",
                "0",
                "-C",
                "0",
                "-g",
                ".6",
                BANK,
                WORK + "take.mid",
            ]
        )

    def drive(self, x, gain, bright=1.0):
        """A tube amplifier into a cabinet of four 12-inch speakers."""
        x = x.mean(1)
        x = x / np.percentile(abs(x), 99.5)
        x = peak(750, 0.7, 5, highpass(110, x))
        hot = np.tanh(resample_poly(x, 4, 1) * gain + 0.18) - np.tanh(0.18)
        x = resample_poly(np.tanh(hot * 1.6), 1, 4)[: self.N]
        x = peak(120, 1, 3, highpass(85, x))
        x = peak(420, 1, -3, x)
        x = peak(2600 * bright, 1.1, 5, x)
        x = lowpass(4800 * bright, x, 4)
        return np.stack([x, x], 1)

    def add(self, x, db, pan=None, rev=0.1):
        """Puts one part in the mix, evened out to a level, with a share for the room."""
        energy = (x**2).mean(1)
        w = SR // 10
        energy = energy[: len(energy) // w * w].reshape(-1, w).mean(1)
        assert energy.max() > 1e-12, "silent part"
        x = x / np.sqrt(energy[energy > energy.max() * 0.03].mean()) * 10 ** (db / 20)
        if pan is not None:
            angle = (pan + 1) * np.pi / 4
            middle = x.mean(1)
            x = np.stack([middle * np.cos(angle), middle * np.sin(angle)], 1) * 1.41
        self.mix += x
        self.rev += x * rev

    def done(self):
        """Adds the room, holds the loudest passages back and fades the last 50 ms."""
        room = hall()
        x = self.mix + np.stack(
            [fftconvolve(self.rev[:, c], room[:, c])[: self.N] for c in (0, 1)], 1
        )
        x = highpass(35, x)
        level = np.sqrt(fftconvolve((x**2).mean(1), np.ones(2205) / 2205, "same").clip(1e-12))
        x *= np.minimum(1, (level / np.percentile(level, 60)) ** -0.4)[:, None]
        x = np.tanh(x / np.percentile(abs(x), 99.8) * 0.9) * 0.9
        fade = int(0.05 * SR)
        x[-fade:] *= np.linspace(1, 0, fade)[:, None]
        return x
