"""Writes the shared rest skeleton. Run: python skeleton.py <anny data dir>"""

import json
import sys
from pathlib import Path

import numpy as np
from makehuman import CONTRACT, PARENT, MakeHuman

ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT / "src/features/broadcast/motion/skeletonRest.json"

GRIP_ALONG, GRIP_OUT = 0.088, 0.03


def unit(v):
    return v / np.linalg.norm(v)


def hands(mh, vertices, joints):
    """Rest directions of each hand and the centre of a gripped bat handle or ball."""
    out = {}
    index, pinky = (mh.rig_joint(vertices, f"{f}_01_l") for f in ("index", "pinky"))
    direction = unit(joints["fingers_l"] - joints["hand_l"])
    across = pinky - index
    across = unit(across - direction * (across @ direction))
    palm = unit(np.cross(across, direction))
    grip = joints["hand_l"] + direction * GRIP_ALONG + palm * GRIP_OUT
    for side, flip in (("l", [1, 1, 1]), ("r", [-1, 1, 1])):
        parts = {"direction": direction, "palm": palm, "grip": grip}
        out[f"hand_{side}"] = {k: rounded(v * flip) for k, v in parts.items()}
    return out


def rounded(v):
    return [round(float(x) + 0.0, 4) for x in v]


if __name__ == "__main__":
    mh = MakeHuman(Path(sys.argv[1]))
    vertices = mh.to_metres(mh.shape())
    joints = mh.joints(vertices)
    bones = {
        name: {"parent": PARENT[name], "position": rounded(joints[name])}
        for name in CONTRACT
    }
    OUT.write_text(json.dumps({"bones": bones, "hands": hands(mh, vertices, joints)}, indent=2) + "\n")
    print(f"wrote {OUT}")
