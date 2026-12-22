#!/usr/bin/env python3
"""Turns recordings of people cheering, jumping and greeting into the broadcast's celebrations.

    python3 packages/scene3d/scripts/motion/recorded/celebrating.py --cache /tmp/celebrating

Needs numpy. Downloads what it lists and writes
`packages/scene3d/src/motion/recorded/celebrating.json`, in the rows that `bake.py` describes.
Cheering, clapping and sulking: Microsoft Rocketbox (MIT). Jumping up and down, high fives and
handshakes: the Carnegie Mellon motion capture database (http://mocap.cs.cmu.edu), from a copy.
"""

import argparse
import json
import pathlib
import urllib.request

import numpy as np

from bake import OUR_LEG, ROOT, SOURCE as ROCKETBOX, arm, at, feet, mirror, pack, rows_of, smooth, span
from bake import yaw_pitch_roll
from running import SOURCE as CMU, person
from skeleton import load

FPS = 30

# kind: (recording, from, to, rows per second), each starting and ending near a relaxed stance.
STANDING = {
    "cheer": [
        # Arms thrown up and kept there: only the arms are used, by people who jump.
        ("cheer-04", 0, 6.2, 15),
        # Those who stand keep moving all the time; stretches that hold one pose are left out.
        ("cheer-05", 0, 6.3, 15),
        ("cheer-01", 16.4, 23.6, 15),
        ("cheer-03", 0, 3.7, 15),
    ],
    "clap": [("claphands-01", 0, 5.8, 30), ("claphands-02", 0, 8.4, 30)],
    "dejected": [
        ("idle-angry-01", 9.5, 20.6, 10),
        ("gestic-listen-sad-01", 4.3, 17.4, 10),
        ("gestic-listen-deny-06", 2.4, 8.4, 12),
        ("idle-angry-02", 4.5, 15.0, 10),
    ],
}
# Whole hops, from the bottom of one crouch to the bottom of a later one, so they can go round.
HOPS = [("49_03", 1.5, 4.0), ("49_03", 7.7, 12.1), ("49_02", 1.8, 3.6)]
# (recording, partner, from, to): somebody's upper body as two people meet, right hand to right hand.
MEETINGS = {
    "high_five": [("20_11", "21_11", 0.45, 1.75), ("21_11", "20_11", 0.45, 1.75)],
    "handshake": [("18_01", "19_01", 0.0, 2.3), ("19_02", "18_02", 0.0, 2.4)],
}
RATE = 30


def cmu(cache, name):
    path = cache / f"{name}.bvh"
    if not path.exists():
        urllib.request.urlretrieve(f"{CMU}/{int(name[:2]):03d}/{name}.bvh", path)
    P, Q, flat = person(path)
    step = 120 // FPS
    return {k: v[::step] for k, v in P.items()}, {k: v[::step] for k, v in Q.items()}, flat


def turn_about(P, Q, heading):
    """Everything as seen by someone for whom `heading`, in radians, is straight ahead."""
    c, s = np.cos(-heading), np.sin(-heading)
    R = np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
    return {k: v @ R.T for k, v in P.items()}, {k: R @ v for k, v in Q.items()}


def upper_rows(P, Q):
    """`bake.rows_of` for a CMU person, whose turns are already measured from a reference pose."""
    leg = OUR_LEG / span(P, "L Thigh", "L Calf", "L Foot")
    hips = (P["L Thigh"] + P["R Thigh"]) / 2 * leg
    floor = min(np.percentile(P[f"{s} Toe0"][:, 1], 4) for s in "LR") * leg
    socket = np.array([0, at("pelvis")[1] - at("thigh_l")[1], 0])
    middle = hips + np.einsum("nij,j->ni", Q["Pelvis"], socket)
    middle[:, 1] += at("ball_l")[1] - floor
    bend = yaw_pitch_roll(np.einsum("nji,njk->nik", Q["Pelvis"], Q["Chest"]))
    gaze = yaw_pitch_roll(Q["Head"])[:, :2]
    turned = yaw_pitch_roll(Q["Pelvis"])
    arms = [arm(P, Q, Q["Chest"], side) for side in "LR"]
    return smooth(np.concatenate([middle * 1000, turned * 10, bend * 10, gaze * 10, *arms], 1), 0.8), leg


def hop(cache, name, start, end):
    """Two-footed hops on one spot. What drifts, drifts while the feet are off the ground."""
    P, Q, flat = cmu(cache, name)
    first, last = int(start * FPS), int(end * FPS)
    hips = lambda i: (P["L Thigh"][i, 1] + P["R Thigh"][i, 1]) / 2
    lowest = lambda near: min(range(near - 8, near + 9), key=hips)
    first, last = lowest(first), lowest(last)
    across = (P["L Thigh"] - P["R Thigh"])[first:last].mean(0)
    P, Q = turn_about(P, Q, np.arctan2(-across[2], across[0]))
    rows, leg = upper_rows(P, Q)
    rows = rows[first : last + 1]
    count = len(rows)
    steps, share = [], []
    for side in "LR":
        toe = smooth(P[f"{side} Toe0"])[first : last + 1] * leg
        ankle = smooth(P[f"{side} Foot"])[first : last + 1] * leg
        along = toe - ankle
        height = toe[:, 1] - np.percentile(toe[:, 1], 5)
        lift = np.degrees(np.arctan2(-along[:, 1], np.hypot(along[:, 0], along[:, 2]))) - np.degrees(flat[side])
        air = height > 0.025
        moved = np.concatenate([[0], np.cumsum(air[1:])]) / max(1, air[1:].sum())
        share.append(moved)
        drift = toe[-1] - toe[0]
        place = toe - moved[:, None] * drift
        yaw = np.degrees(np.arctan2(along[:, 0], along[:, 2]))
        table = np.stack([place[:, 0], np.where(air, height, 0), place[:, 2], yaw, np.maximum(0, lift)], -1)
        # Feet on the ground stay exactly where they came down.
        begin = 0
        for i in range(1, count + 1):
            if i == count or air[i] != air[begin]:
                if not air[begin]:
                    table[begin:i, [0, 2, 3]] = np.median(table[begin:i, [0, 2, 3]], 0)
                begin = i
        table[:, :3] *= 1000
        steps.append(table)
    drift = rows[-1, :3] - rows[0, :3]
    drift[1] = 0
    rows[:, :3] -= np.mean(share, 0)[:, None] * drift
    centre = np.mean([s[:, [0, 2]].mean(0) for s in steps], 0)
    rows[:, [0, 2]] -= centre
    for s in steps:
        s[:, [0, 2]] -= centre
    table = np.concatenate([rows, *steps], 1)
    # The last few rows ease into the first, so it can go round.
    tail = min(8, count // 4)
    table[-tail:] += (table[0] - table[-1]) * np.linspace(0, 1, tail)[:, None] ** 2
    return table, (count - 1) / FPS


def meeting(cache, name, partner, start, end):
    """The upper body only: the legs were walking, and here they stand."""
    P, Q, _ = cmu(cache, name)
    other, _, _ = cmu(cache, partner)
    gap = np.linalg.norm(P["R Hand"] - other["R Hand"], axis=1)
    if name[:2] in ("20", "21"):
        touch = int(gap[int(0.8 * FPS) : int(1.5 * FPS)].argmin()) + int(0.8 * FPS)
    else:
        touch = int(np.flatnonzero(gap < gap.min() + 0.06)[0])
    heading = (other["L Thigh"] + other["R Thigh"] - P["L Thigh"] - P["R Thigh"])[touch]
    P, Q = turn_about(P, Q, np.arctan2(heading[0], heading[2]))
    rows, _ = upper_rows(P, Q)
    a, b = int(start * FPS), min(len(rows), int(end * FPS) + 1)
    rows = rows[a:b]
    # Turns of more than a body can make over planted feet belonged to the walk.
    rows[:, 3] = np.clip(rows[:, 3], -350, 350)
    level = rows[touch - a, :3].copy()
    rows[:, [0, 2]] = 0
    rows[:, 1] = 0.35 * (rows[:, 1] - level[1]) + 985
    return rows, (b - a - 1) / FPS, (touch - a) / FPS


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--cache", default="/tmp/celebrating", type=pathlib.Path)
    cache = parser.parse_args().cache
    cache.mkdir(parents=True, exist_ok=True)
    done, clips = {}, {}

    def add(kind, recording, table, seconds, **more):
        clips.setdefault(kind, []).append(
            {"from": recording, "seconds": round(seconds, 3), "width": table.shape[1], **more, "rows": pack(table)}
        )
        print(f"{kind:10s} {recording:22s} {seconds:5.2f} s {table.shape} {more}")

    for kind, takes in STANDING.items():
        for recording, start, end, rate in takes:
            if recording not in done:
                path = cache / f"m-{recording}.glb"
                if not path.exists():
                    urllib.request.urlretrieve(f"{ROCKETBOX}/m-{recording}/m-{recording}.glb", path)
                done[recording] = np.concatenate(mirror(*rows_of(*load(path, FPS))), 1)
            table = done[recording]
            end = min(end, (len(table) - 1) / FPS)
            times = np.linspace(start, end, round((end - start) * rate) + 1) * FPS
            grid = np.arange(len(table))
            picked = np.stack([np.interp(times, grid, c) for c in table.T], -1)
            if np.ptp(picked[:, 27:], 0).max() < 8:
                picked = picked[:, :27]
            add(kind, recording, picked, end - start)
    for name, start, end in HOPS:
        table, seconds = hop(cache, name, start, end)
        add("hop", name, table, seconds)
    for kind, takes in MEETINGS.items():
        for name, partner, start, end in takes:
            table, seconds, touch = meeting(cache, name, partner, start, end)
            add(kind, name, table, seconds, touch=round(touch, 3))
    target = ROOT / "recorded/celebrating.json"
    target.write_text(json.dumps({"clips": clips}, indent=1) + "\n")
    print(target, target.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
