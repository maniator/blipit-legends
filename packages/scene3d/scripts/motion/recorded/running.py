#!/usr/bin/env python3
"""Turns recorded running into the cycles that the broadcast's jog and run are made of.

    python3 packages/scene3d/scripts/motion/recorded/running.py --cache /tmp/cmu

Needs numpy. Downloads what it lists from a copy of the Carnegie Mellon motion capture database
(http://mocap.cs.cmu.edu) and writes `packages/scene3d/src/motion/recorded/running.json`.

A cycle runs from one landing of the left foot to the next, for the 1.83 m reference athlete:
- `strike`, `toeOff`: metres from the body to the ball of the foot as it lands and leaves;
- `roll`: heel lift in degrees at even moments of the time on the ground;
- `swing`: height in mm, way from toe-off to landing in percent, heel lift, at even moments in the air;
- `body`: the first 27 columns that `bake.py` describes, 16 rows a cycle.
"""

import argparse
import json
import pathlib
import urllib.request

import numpy as np

from bake import OUR_LEG, PHASES, ROOT, REST, arm, pack, yaw_pitch_roll
from bvh import load

SOURCE = "https://raw.githubusercontent.com/una-dinosauria/cmu-mocap/09a07f54f3bbb58797325f009282d0b2048a2871/data"
FPS = 120
# (recording, frame near a landing of the left foot, frame near the next one). Several strides of
# one runner are averaged, which removes the noise and keeps what is their own.
RUNNERS = {
    "jogA": [("09_04", 0, 87), ("09_07", 15, 105), ("09_09", 39, 131), ("09_11", 7, 101)],
    "jogB": [("35_20", 33, 123), ("35_22", 53, 141), ("35_24", 35, 126)],
    "run": [("102_10", 13, 92)],
}
NAMES = {
    "UpLeg": "Thigh", "Leg": "Calf", "Foot": "Foot", "ToeBase": "Toe0",
    "Arm": "UpperArm", "ForeArm": "Forearm", "Hand": "Hand",
}  # fmt: skip
STANCE, AIR = 9, 13
# Ball-of-foot height with the heel down, per unit of sine of the heel strike angle (`gait.ts`).
HEEL = 0.13
BALL = REST["ball_l"]["position"][1]


def smooth(v, reach=3):
    kernel = np.ones(2 * reach + 1) / (2 * reach + 1)
    padded = np.pad(v, ((reach, reach), (0, 0)), mode="edge")
    return np.stack([np.convolve(c, kernel, "valid") for c in padded.T], -1)


def person(path):
    """Positions and turns away from the reference pose, which is the first frame."""
    places, axes = load(path)
    P, names = {}, {"Pelvis": "Hips", "Chest": "Spine1", "Head": "Head"}
    away = lambda k: np.einsum("nij,kj->nik", axes[k], axes[k][0])[1:]
    Q = {ours: away(theirs) for ours, theirs in names.items()}
    flat = {}
    for side in ("Left", "Right"):
        for theirs, ours in NAMES.items():
            P[f"{side[0]} {ours}"] = smooth(places[side + theirs][1:])
        out = 1 if side == "Left" else -1
        Q[f"{side[0]} Hand"] = away(f"{side}Hand") @ np.array(
            [[out, 0, 0], [0, -1, 0], [0, 0, -out]], float
        ).T
        rest = places[side + "ToeBase"][0] - places[side + "Foot"][0]
        flat[side[0]] = np.arctan2(-rest[1], np.hypot(rest[0], rest[2]))
    return P, Q, flat


def grounded(toe, floor):
    speed = np.linalg.norm(np.gradient(toe, 1 / FPS, axis=0), axis=1)
    on = (toe[:, 1] < floor + 0.08) & (speed < 2.0)
    # A frame or two of noise is not a lift-off.
    for i in np.flatnonzero(on):
        gap = np.flatnonzero(on[i + 1 : i + 6])
        if len(gap):
            on[i : i + 1 + gap[0]] = True
    return on


def contact(on, near):
    """First and last frame on the ground of the contact around or after a frame."""
    start = next(i for i in range(max(0, near - 6), len(on)) if on[i])
    while start > 0 and on[start - 1]:
        start -= 1
    end = start
    while end + 1 < len(on) and on[end + 1]:
        end += 1
    return start, end


def cycle(P, Q, flat, first, second):
    leg = OUR_LEG / sum(
        np.linalg.norm(P[f"L {a}"][0] - P[f"L {b}"][0]) for a, b in (("Thigh", "Calf"), ("Calf", "Foot"))
    )
    floor = min(np.percentile(P[f"{s} Toe0"][:, 1], 4) for s in "LR")
    on = {s: grounded(P[f"{s} Toe0"], floor) for s in "LR"}
    hips = (P["L Thigh"] + P["R Thigh"]) / 2
    a, left_off = contact(on["L"], first)
    b, _ = contact(on["L"], second)
    r, right_off = contact(on["R"], (a + b) // 2 - 4)
    way = (hips[b] - hips[a])[[0, 2]]
    length = np.linalg.norm(way)
    along = way / length
    side = np.array([along[1], -along[0]])
    speed = length / (b - a) * FPS

    grid = np.arange(len(hips))
    pick = lambda v, at: np.stack([np.interp(at, grid, c) for c in v.T], -1)
    # The next landing comes along as one row more, to close the cycle by.
    phases = np.arange(PHASES + 1) / PHASES
    times = np.interp(phases, [0, 0.5, 1], [a, r, b])
    # Where someone would be who covered the same ground at one steady speed.
    line = lambda at: (np.asarray(at) - a) / FPS * speed
    ahead = lambda v, at: (pick(v, at)[:, [0, 2]] - hips[a][[0, 2]]) @ along - line(at)
    centre = ahead(hips, np.linspace(a, b, 60)).mean()

    pelvis = Q["Pelvis"]
    heading = np.degrees(np.arctan2(*along))
    turned = yaw_pitch_roll(pelvis)
    turned[:, 0] = (turned[:, 0] - heading + 180) % 360 - 180
    bend = yaw_pitch_roll(np.einsum("nji,njk->nik", pelvis, Q["Chest"]))
    gaze = yaw_pitch_roll(Q["Head"])[:, :2]
    gaze[:, 0] = (gaze[:, 0] - heading + 180) % 360 - 180
    socket = np.array([0, REST["pelvis"]["position"][1] - REST["thigh_l"]["position"][1], 0])
    middle = hips * leg + np.einsum("nij,j->ni", pelvis, socket)
    across = pick(hips, times)[:, [0, 2]] @ side
    across -= across[0] + phases * (way @ side)
    lift = pick(middle, times)[:, 1] - floor * leg + BALL
    fore = (ahead(hips, times) - centre) * leg
    turns = pick(np.concatenate([turned, bend, gaze], 1), times)
    arms = [pick(arm(P, Q, Q["Chest"], s), times) for s in "LR"]
    body = np.concatenate([np.stack([across * leg, lift, fore], -1) * 1000, turns * 10, *arms], 1)
    # Nobody takes the same step twice: what changed from one stride to the next is spread over the
    # cycle, or it would all come at once with every landing of the left foot.
    body = (body - (phases[:, None] - 0.5) * (body[-1] - body[0]))[:-1]
    # Straight ahead on average: whatever is left over is how the camera volume was laid out.
    body[:, :11] -= body[:, :11].mean(0) * np.array([1, 0, 0, 1, 0, 1, 1, 0, 1, 1, 0])

    feet = []
    for s, down, off, again in (("L", a, left_off, b), ("R", r, right_off, None)):
        if again is None:
            # A clip may end before the right foot has landed again: then the left one has to do.
            later = [i for i in range(off + 1, len(on[s])) if on[s][i] and not on[s][i - 1]]
            if not later:
                continue
            again = later[0]
        toe, ankle = P[f"{s} Toe0"], P[f"{s} Foot"]
        foot = toe - ankle
        pitch = np.unwrap(np.arctan2(-foot[:, 1], foot[:, [0, 2]] @ along)) - flat[s]
        pitch = np.degrees(pitch)[:, None]
        reach = lambda at: (ahead(toe, at) - centre) * leg
        strike, toe_off = reach([down])[0], reach([off])[0]
        ground = np.linspace(down, off, STANCE)
        air = np.linspace(off, again, AIR)
        heel = pick(pitch, air)[:, 0]
        height = (pick(toe, air)[:, 1] - floor) * leg - HEEL * np.sin(np.radians(np.maximum(0, -heel)))
        # The ends are on the ground by definition; markers are a little off it.
        height -= np.linspace(height[0], height[-1], AIR)
        # The step the plan makes has this foot leave and land in the same places every time.
        share = (reach(air) - toe_off) / (reach([again])[0] - toe_off)
        feet.append((strike, toe_off, pick(pitch, ground)[:, 0], height, share, heel))
    strike, toe_off, roll, height, share, heel = (np.mean(v, 0) for v in zip(*feet))
    roll[0] = heel[-1] = (roll[0] + heel[-1]) / 2
    print(
        f"  {speed * leg:.2f} m/s, stride {length * leg:.2f} m, "
        f"ground {(left_off - a) / FPS:.2f} s, feet {len(feet)}, right at {(r - a) / (b - a):.2f}"
    )
    return length * leg, speed * leg, strike, toe_off, roll, np.stack([height, share, heel], -1), body


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--cache", default="/tmp/cmu", type=pathlib.Path)
    cache = parser.parse_args().cache
    cache.mkdir(parents=True, exist_ok=True)
    result = {}
    for name, strides in RUNNERS.items():
        print(name)
        taken = []
        for recording, first, second in strides:
            path = cache / f"{recording}.bvh"
            if not path.exists():
                subject = int(recording.split("_")[0])
                urllib.request.urlretrieve(f"{SOURCE}/{subject:03d}/{recording}.bvh", path)
            taken.append(cycle(*person(path), first, second))
        stride, speed, strike, toe_off, roll, swing, body = (np.mean(v, 0) for v in zip(*taken))
        result[name] = {
            "from": [recording for recording, *_ in strides],
            "speed": round(float(speed), 2),
            "stride": round(float(stride), 2),
            "strike": round(float(strike), 3),
            "toeOff": round(float(toe_off), 3),
            "roll": [round(float(v)) for v in roll],
            "swing": [[round(h * 1000), round(z * 100), round(p)] for h, z, p in swing.tolist()],
            "body": pack(body),
        }
        print("  ", {k: v for k, v in result[name].items() if k != "body"})
        print(np.round(body[::2]).astype(int))
    target = ROOT / "recorded/running.json"
    target.write_text(json.dumps(result, indent=1) + "\n")
    print(target, target.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
