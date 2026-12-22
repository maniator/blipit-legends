#!/usr/bin/env python3
"""Turns recorded pitching, throwing, catching and bending into rows for the broadcast's fielders.

    python3 scripts/broadcast/motion/recorded/fielding.py --cache /tmp/cmu

Needs numpy. Downloads what it lists from a copy of the Carnegie Mellon motion capture database
(http://mocap.cs.cmu.edu) and writes `src/features/broadcast/motion/recorded/fielding.json`.

Rows are the 37 columns that `bake.py` describes, for the 1.83 m reference athlete, turned so that
the target is ahead (+z) and moved so that `origin` is the zero point. `events` are seconds from
the first row.
"""

import argparse
import json
import pathlib
import urllib.request

import numpy as np

from bake import ANKLE, OUR_LEG, REST, ROOT, arm, mirror, pack, yaw_pitch_roll
from bvh import load, turn
from running import NAMES, SOURCE

FPS = 120
# `heading`: where the target was, in degrees; `origin`: which foot stands at zero, and when.
# `events` are moments of the recording: the pitchers' and thrower's front foot lands and the hand
# is fastest at `plant` and `release`; the bending people are lowest at `low`.
TAKES = {
    # A right-hander's full windup with a big leg kick, and a second one, more upright.
    "pitchA": {"from": "124_01", "span": (2.1, 4.55), "heading": 5, "origin": ("R", 2.1),
               "events": {"lift": 2.42, "top": 3.0, "plant": 3.6, "release": 3.715, "land": 4.35}},
    "pitchB": {"from": "124_02", "span": (7.3, 9.95), "heading": 4, "origin": ("R", 7.3),
               "events": {"lift": 7.6, "top": 8.1, "plant": 8.73, "release": 8.875, "land": 9.78}},
    # Reaches down with one hand from bent knees and comes up again; mirrored to the glove hand.
    "scoop": {"from": "26_09", "span": (1.0, 3.5), "rate": 30, "heading": 90, "mirror": True,
              "origin": ("R", 1.4), "events": {"low": 2.25}},
    # Catches a ball at the chest with both hands and takes it in.
    "catch": {"from": "34_01", "span": (2.25, 3.0), "rate": 30, "heading": 0, "origin": ("R", 2.3),
              "events": {"catch": 2.68}},
    # An easy throw from the chest, hardly a step, by the same person.
    "toss": {"from": "34_01", "span": (5.1, 6.2), "heading": 0, "origin": ("R", 5.1),
             "events": {"release": 5.62}},
}  # fmt: skip


def smooth(v, reach):
    kernel = np.hanning(2 * reach + 3)[1:-1]
    padded = np.pad(v, ((reach, reach), (0, 0)), mode="edge")
    return np.stack([np.convolve(c, kernel / kernel.sum(), "valid") for c in padded.T], -1)


def person(path, heading, reach=2):
    """Positions and turns away from the reference pose (the first frame), target at +z."""
    places, axes = load(path)
    swing = turn("Y", np.array(-np.radians(heading)))
    P, Q, flat = {}, {}, {}
    away = lambda k: swing @ np.einsum("nij,kj->nik", axes[k], axes[k][0])[1:]
    for ours, theirs in (("Pelvis", "Hips"), ("Chest", "Spine1"), ("Head", "Head")):
        Q[ours] = away(theirs)
    for side in ("Left", "Right"):
        for theirs, ours in NAMES.items():
            P[f"{side[0]} {ours}"] = smooth(places[side + theirs][1:] @ swing.T, reach)
        out = 1 if side == "Left" else -1
        Q[f"{side[0]} Hand"] = away(f"{side}Hand") @ np.array(
            [[out, 0, 0], [0, -1, 0], [0, 0, -out]], float
        ).T
        rest = places[side + "ToeBase"][0] - places[side + "Foot"][0]
        across = np.array([rest[2], 0, -rest[0]]) / np.hypot(rest[0], rest[2])
        Q[f"{side[0]} Across"] = away(f"{side}Foot") @ across
        flat[side[0]] = np.degrees(np.arctan2(-rest[1], np.hypot(rest[0], rest[2])))
    return P, Q, flat


def stretches(on):
    edges = np.flatnonzero(np.diff(np.concatenate([[0], on.astype(int), [0]])))
    return edges.reshape(-1, 2)


def foot_angles(along, across):
    """Yaw and heel lift, also for a foot dragged on its toe, which points backward past straight down."""
    yaw = np.arctan2(-across[:, 2], across[:, 0])
    ahead = along[:, 0] * np.sin(yaw) + along[:, 2] * np.cos(yaw)
    return np.degrees(np.unwrap(yaw)), np.degrees(np.unwrap(np.arctan2(-along[:, 1], ahead)))


def feet(P, Q, flat, leg, first, last):
    """Ball of each foot, yaw and heel lift. A foot that carries weight is held perfectly still."""
    columns = []
    for s in "LR":
        toe, ankle = P[f"{s} Toe0"], P[f"{s} Foot"]
        along = toe - ankle
        yaw, lift = foot_angles(along, Q[f"{s} Across"])
        lift -= flat[s]
        floor = np.percentile(toe[first:last, 1], 5)
        ball = toe * leg
        ball[:, 1] = np.maximum(0, toe[:, 1] - floor - 0.012) * leg
        row = np.concatenate([ball * 1000, yaw[:, None], lift[:, None]], 1)
        speed = np.linalg.norm(np.gradient(toe, 1 / FPS, axis=0), axis=1)
        still = (speed < 0.35) & (toe[:, 1] < floor + 0.05)
        # Someone lands on a foot that still gives a little.
        still |= (speed < 1.3) & (toe[:, 1] < floor + 0.02)
        held = row.copy()
        for a, b in stretches(still):
            if b - a < 8:
                continue
            spot = np.median(row[a:b, :3], 0)
            held[a:b, [0, 2]] = spot[[0, 2]]
            held[a:b, 1] = 0
            # Into and out of the hold over a few frames, so nothing jumps.
            for k in range(1, 9):
                w = 1 - k / 9
                for i, edge in ((a - k, a), (b - 1 + k, b - 1)):
                    if 0 <= i < len(row) and not still[i]:
                        held[i, :3] += (held[edge, :3] - row[edge, :3]) * w
        held[:, 1] = np.maximum(0, held[:, 1])
        turns = smooth(held[:, 3:], 4)
        # A flat foot under weight cannot swivel; it catches up once the heel is off the ground.
        for i in range(first + 1, len(turns)):
            most = 0.4 if held[i, 1] < 6 and turns[i, 1] < 15 else 5
            turns[i, 0] = turns[i - 1, 0] + np.clip(turns[i, 0] - turns[i - 1, 0], -most, most)
        columns.append(np.concatenate([held[:, :3], turns], 1))
    return np.concatenate(columns, 1)


def rows_of(P, Q, flat, first, last):
    leg = OUR_LEG / sum(
        np.linalg.norm(P[f"L {a}"][0] - P[f"L {b}"][0]) for a, b in (("Thigh", "Calf"), ("Calf", "Foot"))
    )
    pelvis, chest = Q["Pelvis"], Q["Chest"]
    hips = (P["L Thigh"] + P["R Thigh"]) / 2
    # Ankle height with the foot flat: the lowest either ankle stands during the take.
    ankle = min(np.percentile(P[f"{s} Foot"][first:last, 1], 5) for s in "LR")
    socket = np.array([0, REST["pelvis"]["position"][1] - REST["thigh_l"]["position"][1], 0])
    at = hips * leg + np.einsum("nij,j->ni", pelvis, socket)
    at[:, 1] += ANKLE - ankle * leg
    body = np.concatenate(
        [
            at * 1000,
            yaw_pitch_roll(pelvis) * 10,
            yaw_pitch_roll(np.einsum("nji,njk->nik", pelvis, chest)) * 10,
            yaw_pitch_roll(Q["Head"])[:, :2] * 10,
            arm(P, Q, chest, "L"),
            arm(P, Q, chest, "R"),
        ],
        1,
    )
    return smooth(body, 2), feet(P, Q, flat, leg, first, last)


def bake(path, take):
    rate = take.get("rate", 60)
    start, end = take["span"]
    P, Q, flat = person(path, take.get("heading", 0))
    first, last = int(start * FPS), int(end * FPS)
    rows, steps = rows_of(P, Q, flat, first, last)
    if take.get("mirror"):
        rows, steps = mirror(rows, steps)
    foot, moment = take["origin"]
    zero = steps[int(moment * FPS)][[0, 2] if foot == "L" else [5, 7]]
    rows[:, [0, 2]] -= zero
    steps[:, [0, 2]] -= zero
    steps[:, [5, 7]] -= zero
    table = np.concatenate([rows, steps], 1)
    # A turn of more than half a circle is somebody going the short way round.
    for column in (3, 9):
        table[:, column] -= 3600 * np.round(table[first:last, column].mean() / 3600)
    times = np.linspace(start, end, round((end - start) * rate) + 1) * FPS
    grid = np.arange(len(table))
    return np.stack([np.interp(times, grid, c) for c in table.T], -1)


def fetch(cache, recording):
    path = cache / f"{recording}.bvh"
    if not path.exists():
        subject = int(recording.split("_")[0])
        urllib.request.urlretrieve(f"{SOURCE}/{subject:03d}/{recording}.bvh", path)
    return path


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--cache", default="/tmp/cmu", type=pathlib.Path)
    cache = parser.parse_args().cache
    cache.mkdir(parents=True, exist_ok=True)
    result = {}
    for name, take in TAKES.items():
        rows = bake(fetch(cache, take["from"]), take)
        start, end = take["span"]
        result[name] = {
            "from": take["from"],
            "seconds": round(end - start, 3),
            "events": {k: round(v - start, 3) for k, v in take["events"].items()},
            "rows": pack(rows),
        }
    target = ROOT / "recorded/fielding.json"
    target.write_text(json.dumps(result, indent=1) + "\n")
    print(target, target.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
