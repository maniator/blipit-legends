"""Reads a Carnegie Mellon motion capture clip (BVH) as world positions and rotations."""

import numpy as np

# The database's lengths are inches at a scale of 0.45.
METRES = 0.0254 / 0.45


def turn(axis, angle):
    c, s, o = np.cos(angle), np.sin(angle), np.zeros_like(angle)
    one = o + 1
    rows = {
        "X": [one, o, o, o, c, -s, o, s, c],
        "Y": [c, o, s, o, one, o, -s, o, c],
        "Z": [c, -s, o, s, c, o, o, o, one],
    }[axis]
    return np.stack(rows, -1).reshape(angle.shape + (3, 3))


def load(path):
    """`(positions, axes)` by joint name, one row per frame."""
    lines = open(path).read().split("\n")
    at = next(i for i, line in enumerate(lines) if line.startswith("MOTION"))
    joints, now = [], -1
    for line in lines[:at]:
        word = line.split()
        if not word:
            continue
        if word[0] in ("ROOT", "JOINT", "End"):
            name = joints[now]["name"] + "_end" if word[0] == "End" else word[1]
            joints.append({"name": name, "parent": now, "channels": []})
            now = len(joints) - 1
        elif word[0] == "OFFSET":
            joints[now]["offset"] = np.array([float(x) for x in word[1:]]) * METRES
        elif word[0] == "CHANNELS":
            joints[now]["channels"] = word[2:]
        elif word[0] == "}":
            now = joints[now]["parent"]
    rows = np.array([[float(x) for x in line.split()] for line in lines[at + 3 :] if line.strip()])
    positions, axes, column = {}, {}, 0
    for joint in joints:
        offset = np.tile(joint["offset"], (len(rows), 1))
        own = np.tile(np.eye(3), (len(rows), 1, 1))
        for channel in joint["channels"]:
            values = rows[:, column]
            column += 1
            if channel.endswith("position"):
                offset[:, "XYZ".index(channel[0])] = values * METRES
            else:
                own = own @ turn(channel[0], np.radians(values))
        name = joint["name"]
        if joint["parent"] < 0:
            positions[name], axes[name] = offset, own
        else:
            parent = joints[joint["parent"]]["name"]
            positions[name] = positions[parent] + np.einsum("nij,nj->ni", axes[parent], offset)
            axes[name] = axes[parent] @ own
    return positions, axes
