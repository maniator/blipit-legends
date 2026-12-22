#!/usr/bin/env python3
"""Turns recorded human movement into goal-space rows for the broadcast players.

    python3 scripts/broadcast/motion/recorded/bake.py --cache /tmp/rocketbox

Needs numpy. Downloads what it lists, about 1 MB each, and writes
`src/features/broadcast/motion/recorded/people.json`. Standing: Microsoft Rocketbox (MIT), where
every clip starts and ends in the same pose, which is where the broadcast's own `STAND` comes
from. Walking: 100STYLE by Ian Mason et al. (CC BY 4.0), in the SOMA conversion by seu-zuxing.

A row holds, for the 1.83 m reference athlete: pelvis xyz mm, hips and chest yaw/pitch/roll in
0.1 degrees, gaze yaw/pitch in 0.1 degrees, then for each arm the wrist from the shoulder in mm,
the elbow's direction x100, forearm turn and wrist flexion in degrees; clips with steps add
ball-of-foot xyz mm, yaw and heel lift in degrees for each foot. Rows are stored as differences,
zigzag varints, base64.
"""

import argparse
import base64
import json
import pathlib
import urllib.request

import numpy as np

from skeleton import load, load_soma

SOURCE = "https://huggingface.co/datasets/codepawl/rocketbox-motions-glb/resolve/main/skeleton"
WALK = "https://huggingface.co/datasets/seu-zuxing/100STYLE-SOMA/resolve/main/npz/Neutral_FW.npz"
ROOT = pathlib.Path(__file__).parents[4] / "src/features/broadcast/motion"
FPS = 30

# name: (recording, from, to, rows per second). Cuts are where the person is back near neutral.
CLIPS = {
    "stand": [
        ("idle-waiting-01", 7.4, 22.8, 10),
        ("idle-neutral-06", 0, 12.6, 10),
        ("gestic-listen-relaxed-01", 1.7, 14.1, 10),
        ("idle-waiting-02", 7.4, 20.6, 10),
        ("idle-nervous-01", 5.6, 16.5, 10),
        ("idle-neutral-07", 4.2, 18.2, 10),
        ("idle-waiting-01", 22.8, 35.0, 10),
        ("idle-neutral-08", 2.6, 18.7, 10),
        ("gestic-listen-neutral-03", 1.2, 15.8, 10),
        ("idle-waiting-02", 22.9, 33.5, 10),
        ("idle-neutral-06", 13.9, 26.8, 10),
        ("gestic-listen-relaxed-01", 14.1, 27.1, 10),
        ("idle-nervous-01", 20.0, 31.0, 10),
        ("idle-waiting-01", 35.0, 47.0, 10),
        ("idle-neutral-05", 22.9, 34.6, 10),
        ("idle-waiting-02", 0, 13.9, 10),
    ],
    "look": [
        ("idle-look-around-03", 0, 7.6, 12),
        ("idle-look-around-01", 0, 4.6, 15),
        ("idle-nervous-03", 0, 9.5, 12),
        ("idle-look-around-02", 0, 4.5, 15),
    ],
    "stretch": [
        ("idle-stretch-arms-01", 0, 6.6, 15),
        ("idle-shake-arms-01", 0, 3.6, 15),
        ("idle-shake-leg-01", 0, 4.4, 15),
        ("idle-roll-head-01", 0, 7.6, 12),
    ],
    # Mirrored, the free right hand brushes off a shoulder and goes up to the cap.
    "fidget": [
        ("idle-touch-hair-01", 0, 5.0, 15),
        ("idle-dust-02", 0, 5.5, 15),
    ],
}

REST = json.loads((ROOT / "skeletonRest.json").read_text())["bones"]
at = lambda bone: np.array(REST[bone]["position"])
size = lambda *bones: sum(np.linalg.norm(at(b) - at(a)) for a, b in zip(bones, bones[1:]))
OUR_ARM = size("upperarm_l", "lowerarm_l", "hand_l")
OUR_LEG = size("thigh_l", "calf_l", "foot_l")
# How far the recorded hips are above the ankles becomes the same bend in our longer legs.
ANKLE = at("foot_l")[1]

unit = lambda v: v / np.maximum(1e-9, np.linalg.norm(v, axis=-1, keepdims=True))
dot = lambda a, b: np.sum(a * b, -1)
span = lambda P, *bones: sum(
    np.linalg.norm(P[b][0] - P[a][0]) for a, b in zip(bones, bones[1:])
)


def smooth(values, sigma=1.2):
    """Light blur over time; capture noise is a few frames long, movement is not."""
    reach = 4
    kernel = np.exp(-0.5 * (np.arange(-reach, reach + 1) / sigma) ** 2)
    kernel /= kernel.sum()
    padded = np.pad(values, ((reach, reach), (0, 0)), mode="edge")
    return np.stack([np.convolve(c, kernel, "valid") for c in padded.T], -1)


def body(axes):
    """Biped torso bones run x up and y forward; ours are x left, y up, z forward."""
    up, front = axes[:, :, 0], axes[:, :, 1]
    return np.stack([np.cross(up, front), up, front], -1)


def yaw_pitch_roll(m):
    yaw = np.unwrap(np.arctan2(m[:, 0, 2], m[:, 2, 2]))
    pitch = np.arcsin(np.clip(-m[:, 1, 2], -1, 1))
    roll = np.arctan2(m[:, 1, 0], m[:, 1, 1])
    return np.degrees(np.stack([yaw, pitch, roll], -1))


def arm(P, Q, chest, side):
    s = 1 if side == "L" else -1
    shoulder, elbow, wrist = (P[f"{side} {b}"] for b in ("UpperArm", "Forearm", "Hand"))
    scale = OUR_ARM / span(P, f"{side} UpperArm", f"{side} Forearm", f"{side} Hand")
    local = lambda v: np.einsum("nji,nj->ni", chest, v)
    reach = unit(wrist - shoulder)
    out = elbow - shoulder - reach * dot(elbow - shoulder, reach)[:, None]
    # A straight arm's elbow points nowhere in particular; let it settle behind.
    out += np.einsum("nij,j->ni", chest, np.array([0.15 * s, -0.05, -0.99])) * 0.03
    forearm = unit(wrist - elbow)
    palm = Q[f"{side} Hand"][:, :, 1]
    fingers = Q[f"{side} Hand"][:, :, 0]
    thumb = unit(np.cross(palm, forearm) * s)
    neutral = shoulder - elbow
    neutral = unit(neutral - forearm * dot(neutral, forearm)[:, None])
    turn = s * np.degrees(np.arctan2(dot(np.cross(neutral, thumb), forearm), dot(neutral, thumb)))
    across = np.cross(forearm, thumb) * s
    flex = np.degrees(np.arctan2(dot(fingers, across), dot(fingers, forearm)))
    return np.concatenate(
        [
            local(wrist - shoulder) * scale * 1000,
            local(unit(out)) * 100,
            np.clip(turn, -95, 95)[:, None],
            np.clip(flex, -60, 60)[:, None],
        ],
        1,
    )


def feet(P, Q, scale):
    """Planted feet are held perfectly still; only real steps move them."""
    columns = []
    for side in "LR":
        toe, ankle = smooth(P[f"{side} Toe0"]), smooth(P[f"{side} Foot"])
        along = toe - ankle
        yaw = np.degrees(np.arctan2(along[:, 0], along[:, 2]))
        pitch = np.degrees(np.arctan2(-along[:, 1], np.hypot(along[:, 0], along[:, 2])))
        ball = np.stack([toe[:, 0], np.maximum(0, toe[:, 1] - toe[:, 1].min()), toe[:, 2]], -1)
        row = np.concatenate([ball * scale * 1000, yaw[:, None], (pitch - pitch[0])[:, None]], 1)
        speed = np.linalg.norm(np.gradient(toe, 1 / FPS, axis=0), axis=1)
        moving = np.convolve(speed > 0.06, np.ones(5), "same") > 0
        fixed = row.copy()
        start = 0
        for i in range(1, len(row) + 1):
            if i == len(row) or moving[i] != moving[start]:
                if not moving[start]:
                    fixed[start:i] = np.median(row[start:i], 0)
                    fixed[start:i, 1] = 0
                    fixed[start:i, 4] = np.maximum(0, fixed[start:i, 4])
                start = i
        columns.append(fixed)
    return np.concatenate(columns, 1)


def rows_of(P, Q):
    leg = OUR_LEG / span(P, "L Thigh", "L Calf", "L Foot")
    pelvis_axes, chest_axes, head_axes = (body(Q[b]) for b in ("Pelvis", "Spine2", "Head"))
    hips_at = (P["L Thigh"] + P["R Thigh"]) / 2
    ankle = P["L Foot"][0, 1]
    socket = np.array([0, at("pelvis")[1] - at("thigh_l")[1], 0])
    pelvis = np.stack(
        [hips_at[:, 0] * leg, (hips_at[:, 1] - ankle) * leg + ANKLE, hips_at[:, 2] * leg], -1
    )
    pelvis += np.einsum("nij,j->ni", pelvis_axes, socket)
    bend = np.einsum("nji,njk->nik", pelvis_axes, chest_axes)
    gaze = yaw_pitch_roll(head_axes)[:, :2]
    gaze[:, 1] -= gaze[0, 1]
    body_rows = np.concatenate(
        [
            pelvis * 1000,
            yaw_pitch_roll(pelvis_axes) * 10,
            yaw_pitch_roll(bend) * 10,
            gaze * 10,
            arm(P, Q, chest_axes, "L"),
            arm(P, Q, chest_axes, "R"),
        ],
        1,
    )
    return smooth(body_rows), feet(P, Q, leg)


# Sideways columns: pelvis x, turns and tilts, gaze, elbow and wrist x of each arm.
ARMS = (slice(11, 19), slice(19, 27))
FLIPPED = [0, 3, 5, 6, 8, 9, 11, 14, 19, 22]


def mirror(rows, steps):
    """The recorded person rests on the left leg; ours keeps the weight on the right."""
    rows, steps = rows.copy(), np.concatenate([steps[:, 5:], steps[:, :5]], 1)
    rows[:, FLIPPED] *= -1
    left = rows[:, ARMS[0]].copy()
    rows[:, ARMS[0]] = rows[:, ARMS[1]]
    rows[:, ARMS[1]] = left
    steps[:, [0, 3, 5, 8]] *= -1
    return rows, steps


# Rough frame of a left heel strike and the next one, on the straightest and quickest stretches.
CYCLES = [(86, 127), (127, 167), (248, 288), (332, 374), (421, 462), (753, 796)]
PHASES = 16


def walking(path):
    """Whole strides from one left heel strike to the next, as deviations from a straight walk."""
    P, Q = load_soma(path)
    leg = OUR_LEG / span(P, "L Thigh", "L Calf", "L Foot")
    pelvis, chest, head = (Q[b] for b in ("Pelvis", "Spine2", "Head"))
    hips = (P["L Thigh"] + P["R Thigh"]) / 2
    arms = [arm(P, Q, chest, side) for side in "LR"]
    bend = yaw_pitch_roll(np.einsum("nji,njk->nik", pelvis, chest))
    strides, feet_seen = [], []

    def strike(near):
        ahead = P["L Foot"] - P["R Foot"]
        window = range(near - 6, near + 7)
        return max(window, key=lambda i: np.hypot(ahead[i, 0], ahead[i, 2]))

    for start, end in CYCLES:
        a, b = strike(start), strike(end)
        times = a + (b - a) * np.arange(PHASES) / PHASES
        pick = lambda v: np.stack([np.interp(times, np.arange(len(v)), c) for c in v.T], -1)
        along = (hips[b] - hips[a])[[0, 2]]
        length = np.linalg.norm(along)
        along /= length
        side = np.array([along[1], -along[0]])
        turned = yaw_pitch_roll(pelvis)
        heading = np.degrees(np.arctan2(along[0], along[1]))
        turned[:, 0] = (turned[:, 0] - heading + 180) % 360 - 180
        gaze = yaw_pitch_roll(np.einsum("nji,njk->nik", pelvis, head))[:, :2]
        gaze[:, 0] += turned[:, 0]
        flat = pick(hips[:, [0, 2]]) - hips[a][[0, 2]]
        progress = (np.arange(PHASES) / PHASES * length)[:, None]
        off = np.stack([flat @ side, pick(hips)[:, 1], (flat @ along)[:, None][:, 0] - progress[:, 0]], -1)
        off -= off.mean(0)
        turns = pick(np.concatenate([turned, bend, gaze], 1))
        turns -= turns.mean(0) * np.array([1, 0, 1, 1, 0, 1, 1, 1])
        strides.append(
            np.concatenate([off * leg * 1000, turns * 10, pick(arms[0]), pick(arms[1])], 1)
        )
        for name in "LR":
            toe, ankle = P[f"{name} Toe0"], P[f"{name} Foot"]
            pitch = np.degrees(np.arctan2((ankle - toe)[:, 1], np.hypot(*(toe - ankle)[:, [0, 2]].T)))
            ahead = (toe - hips)[:, [0, 2]] @ along
            sideways = (toe - hips)[:, [0, 2]] @ side
            feet_seen.append(pick(np.stack([ahead * leg, toe[:, 1] * leg, pitch, sideways * leg], -1)))
        print(f"walk     {length * leg:.2f} m in {(b - a) / FPS:.2f} s")
    seen = np.array(feet_seen).reshape(-1, 2, PHASES, 4).mean(0)
    for name, foot in zip("LR", seen):
        print(f"{name} foot: ahead, height, heel lift, sideways by phase\n", np.round(foot.T, 2))
    # Ease the last stride into the first, so the strip can go round.
    rows = np.concatenate(strides)
    gap = rows[0] - (2 * rows[-1] - rows[-2])
    rows[-PHASES // 2 :] += gap * np.linspace(0, 1, PHASES // 2 + 1)[1:, None]
    return rows


def pack(rows):
    steps = np.diff(np.round(rows).astype(int), axis=0, prepend=0).T.ravel()
    out = bytearray()
    for step in steps:
        value = (int(step) << 1) ^ (int(step) >> 63)
        while value > 127:
            out.append(value & 127 | 128)
            value >>= 7
        out.append(value)
    return base64.b64encode(bytes(out)).decode()


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--cache", default="/tmp/rocketbox", type=pathlib.Path)
    cache = parser.parse_args().cache
    cache.mkdir(parents=True, exist_ok=True)
    done, clips, neutral = {}, {}, None
    for name, takes in CLIPS.items():
        clips[name] = []
        for recording, start, end, rate in takes:
            if recording not in done:
                path = cache / f"m-{recording}.glb"
                if not path.exists():
                    urllib.request.urlretrieve(f"{SOURCE}/m-{recording}/m-{recording}.glb", path)
                done[recording] = mirror(*rows_of(*load(path, FPS)))
            rows, steps = done[recording]
            if neutral is None:
                neutral = np.concatenate([rows[0], steps[0]])
            count = round((end - start) * rate) + 1
            times = np.linspace(start, end, count) * FPS
            first, last = int(start * FPS), min(len(steps), int(end * FPS) + 1)
            walks = np.ptp(steps[first:last], 0).max() > 8
            table = np.concatenate([rows, steps], 1) if walks else rows
            grid = np.arange(len(table))
            picked = np.stack([np.interp(times, grid, c) for c in table.T], -1)
            clips[name].append(
                {"from": recording, "seconds": round(end - start, 3), "width": picked.shape[1],
                 "rows": pack(picked)}
            )  # fmt: skip
            print(f"{name:8s} {recording:26s} {end - start:5.1f} s{'  steps' if walks else ''}")
    walk = cache / "Neutral_FW.npz"
    if not walk.exists():
        urllib.request.urlretrieve(WALK, walk)
    strides = walking(walk)
    target = ROOT / "recorded/people.json"
    target.parent.mkdir(exist_ok=True)
    result = {"neutral": [round(float(v)) for v in neutral], "clips": clips,
              "walk": {"phases": PHASES, "strides": len(CYCLES), "width": strides.shape[1], "rows": pack(strides)}}
    target.write_text(json.dumps(result, indent=1) + "\n")
    print(target, target.stat().st_size, "bytes")
    print("neutral", result["neutral"])


if __name__ == "__main__":
    main()
