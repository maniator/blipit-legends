#!/usr/bin/env python3
"""Turns recorded habits into goal-space rows: hands to the face, talk, laughter, sitting about.

    python3 packages/scene3d/scripts/motion/recorded/habits.py --cache /tmp/rocketbox

Needs numpy. Downloads what it lists from the Microsoft Rocketbox library (MIT) and writes
`packages/scene3d/src/motion/recorded/habits.json`. Rows are the ones `bake.py` documents.

The free right hand does the recorded work, so nothing is mirrored: a glove stays on the left.
"""

import argparse
import json
import pathlib
import urllib.request

import numpy as np

from bake import FPS, ROOT, SOURCE, pack, rows_of
from skeleton import load

# name: (recording, from, to, rows per second), cut where the person is near neutral.
STANDING = {
    "face": [
        ("idle-touch-face-01", 0, 6.0, 15),
        ("idle-cough-01", 0, 3.6, 15),
    ],
    "cap": [("idle-scratch-head-01", 0, 5.0, 15)],
    "breathe": [("idle-breathe-02", 0, 10.0, 8)],
    "think": [("gestic-thoughtful-01", 0, 7.6, 10)],
    "laugh": [("gestic-laugh-low", 0, 11.3, 12), ("gestic-laugh-loud", 0, 16.6, 10)],
    "talk_left": [("gestic-talk-left-01", 0, 14.8, 10), ("gestic-talk-left-01", 14.8, 29.6, 10)],
    "talk_right": [("gestic-talk-right-01", 0, 14.6, 10), ("gestic-talk-right-01", 14.6, 29.2, 10)],
    "listen_left": [("gestic-listen-left-01", 0, 12.5, 8), ("gestic-listen-left-01", 12.5, 25.0, 8)],
    "listen_right": [("gestic-listen-right-01", 0, 15.0, 8)],
}
SEATED = {
    "sit": [
        ("sit-chair-idle-waiting-01", 0, 13.0, 8),
        ("sit-chair-idle-relaxed-01", 0, 36.4, 8),
        ("sit-chair-idle-waiting-02", 12.0, 24.0, 8),
        ("sit-chair-idle-waiting-01", 26.0, 38.0, 8),
        ("sit-chair-idle-neutral-01", 0, 36.1, 8),
        ("sit-chair-idle-waiting-02", 36.0, 48.2, 8),
    ],
    "sit_habit": [
        ("sit-chair-idle-touch-face", 0, 7.2, 12),
        ("sit-chair-idle-look-around", 0, 8.6, 10),
        ("sit-chair-gestic-thoughtful", 0, 16.3, 8),
        ("sit-chair-idle-roll-head", 0, 9.9, 10),
        ("sit-chair-idle-touch-hair", 0, 7.3, 12),
    ],
}
# Nobody was recorded talking in a chair: head, chest and gestures come from people standing.
SEATED_TALK = ("talk_left", "talk_right", "listen_left", "listen_right", "laugh")
# The heave of the chest and the drop of the head in a cough, without the hand: that is a spit.
SPIT = [("idle-cough-02", 0, 4.6, 15), ("idle-cough-01", 0, 3.6, 15)]

LEFT, RIGHT, UPPER = slice(11, 19), slice(19, 27), slice(6, 11)
# A wrist this far below the shoulder, in mm, hangs; a hand raised past the second one gestures.
HANGING, RAISED = -470, -330


def cut(rows, start, end, rate):
    count = round((end - start) * rate) + 1
    times = np.linspace(start, end, count) * FPS
    grid = np.arange(len(rows))
    return np.stack([np.interp(times, grid, c) for c in rows.T], -1)


def seat_upper(rows, seated):
    """Sits a standing person down: legs and resting hands from the seat, the rest as recorded."""
    out = np.tile(seated, (len(rows), 1))[:, :27]
    out[:, UPPER] += rows[:, UPPER]
    for side in (LEFT, RIGHT):
        height = rows[:, side.start + 1]
        k = np.clip((height - HANGING) / (RAISED - HANGING), 0, 1)[:, None]
        k = k * k * (3 - 2 * k)
        out[:, side] = out[:, side] * (1 - k) + rows[:, side] * k
    return out


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--cache", default="/tmp/rocketbox", type=pathlib.Path)
    cache = parser.parse_args().cache
    cache.mkdir(parents=True, exist_ok=True)
    known = {}

    def recording(name):
        if name not in known:
            path = cache / f"m-{name}.glb"
            if not path.exists():
                urllib.request.urlretrieve(f"{SOURCE}/m-{name}/m-{name}.glb", path)
            known[name] = rows_of(*load(path, FPS))
        return known[name]

    clips = {}

    def add(name, source, seconds, rows):
        clips.setdefault(name, []).append(
            {"from": source, "seconds": round(seconds, 3), "width": rows.shape[1], "rows": pack(rows)}
        )
        print(f"{name:18s} {source:28s} {seconds:5.1f} s")

    body, steps = recording("sit-chair-breathe-01")
    seated = np.concatenate([body[0], steps[0]])
    standing = {}
    for name, takes in STANDING.items():
        for source, start, end, rate in takes:
            rows = cut(recording(source)[0], start, end, rate)
            standing.setdefault(name, []).append((source, end - start, rows))
            # Nobody laughs standing up, for now.
            if name != "laugh":
                add(name, source, end - start, rows)
    for source, start, end, rate in SPIT:
        rows = cut(recording(source)[0], start, end, rate)
        rows[:, LEFT], rows[:, RIGHT] = rows[0, LEFT], rows[0, RIGHT]
        add("spit", source, end - start, rows)
    for name, takes in SEATED.items():
        for source, start, end, rate in takes:
            rows, steps = recording(source)
            moved = np.ptp(steps, 0).max() > 8
            add(name, source, end - start, cut(np.concatenate([rows, steps], 1) if moved else rows, start, end, rate))
    for name in SEATED_TALK:
        for source, seconds, rows in standing[name]:
            add(f"sit_{name}", source, seconds, seat_upper(rows, seated))

    target = ROOT / "recorded/habits.json"
    result = {"seated": [round(float(v)) for v in seated], "clips": clips}
    target.write_text(json.dumps(result, indent=1) + "\n")
    print(target, target.stat().st_size, "bytes")
    print("seated", result["seated"])


if __name__ == "__main__":
    main()
