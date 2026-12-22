#!/usr/bin/env python3
"""Prints how a recorded hitter's hips and chest turn, for `motion/recorded/swing.ts`.

    python3 packages/scene3d/scripts/motion/recorded/swing.py 124_07.bvh

Needs numpy. The clip is subject 124, trial 7 of the Carnegie Mellon motion capture database
(http://mocap.cs.cmu.edu): two slow practice swings with nothing in the hands, so the trunk is used
and the hands and bat are not. Columns: seconds from contact, then yaw, pitch and roll of the hips
and of the chest on the hips, in degrees, for a right-handed batter with the plate ahead (+z) and
the pitcher to the left (+x).
"""

import argparse

import numpy as np

from bvh import load

FPS = 120
SWINGS = ((2.1, 3.4), (7.9, 9.1))
# The hands are fastest just after they pass the place where the bat would meet the ball.
CONTACT_BEFORE_PEAK = 0.05


def angles(m):
    yaw = np.unwrap(np.arctan2(m[:, 0, 2], m[:, 2, 2]))
    pitch = np.arcsin(np.clip(-m[:, 1, 2], -1, 1))
    return np.degrees(np.stack([yaw, pitch, np.arctan2(m[:, 1, 0], m[:, 1, 1])], -1))


parser = argparse.ArgumentParser()
parser.add_argument("clip")
places, axes = load(parser.parse_args().clip)
# The first frame is the reference pose; everything is measured from it.
hips, spine = (
    np.einsum("nij,kj->nik", axes[k], axes[k][0])[1:] for k in ("Hips", "Spine1")
)
places = {name: rows[1:] for name, rows in places.items()}
turned = angles(hips)
chest = angles(np.einsum("nji,njk->nik", hips, spine))
speed = np.linalg.norm(np.gradient(places["LeftHand"], 1 / FPS, axis=0), axis=1)

for begin, end in SWINGS:
    first, last = int(begin * FPS), int(end * FPS)
    ahead = (places["LeftToeBase"][first] - places["RightToeBase"][first])[[0, 2]]
    plate = np.array([-ahead[1], ahead[0]])
    if hips[first][[0, 2], 2] @ plate < 0:
        plate = -plate
    heading = np.degrees(np.arctan2(plate[0], plate[1]))
    contact = first + speed[first:last].argmax() - round(CONTACT_BEFORE_PEAK * FPS)
    print("\n  t      hips              chest")
    for i in range(first, last, 6):
        yaw = (turned[i, 0] - heading + 180) % 360 - 180
        row = [yaw, *turned[i, 1:], *chest[i]]
        print(f"{(i - contact) / FPS:6.2f}", " ".join(f"{v:5.0f}" for v in row))
