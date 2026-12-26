"""Helper bones that keep joints full when they bend, and the weights that use them.

The contract's 26 bones carry the pose. The renderer derives these from them:
half-angle bones sit in elbows, knees, hips and shoulders, a forearm bone shares the wrist's
twist, and finger joints repeat the knuckles' curl. `rig.json` tells the renderer how.
"""

import numpy as np
from makehuman import FINGERS
from meshops import Nearest

# name: (parent, position rule, driver, rule, share)
HALVES = {
    "elbow": ("upperarm", "lowerarm", 0.5),
    "knee": ("thigh", "calf", 0.5),
    "hip": ("pelvis", "thigh", 0.5),
    "shoulder": ("clavicle", "upperarm", 0.5),
}


def helpers(athlete, vertices):
    """[(name, parent, position, driver, mode, share)] for the renderer."""
    j, out = athlete.joints, []
    for s in "lr":
        for name, (parent, driver, share) in HALVES.items():
            parent = parent if parent == "pelvis" else f"{parent}_{s}"
            mode = "swing" if name in ("hip", "shoulder") else "half"
            out.append((f"{name}_{s}", parent, j[f"{driver}_{s}"], f"{driver}_{s}", mode, share))
        middle = (j[f"lowerarm_{s}"] + j[f"hand_{s}"]) / 2
        out.append((f"forearm_{s}", f"lowerarm_{s}", middle, f"hand_{s}", "twist", 0.6))
        joint = lambda bone: np.mean([athlete.mh.rig_joint(vertices, f"{f}_{bone}_{s}") for f in FINGERS], axis=0)  # noqa: E731
        out.append((f"fingers_mid_{s}", f"fingers_{s}", joint("02"), f"fingers_{s}", "copy", 1.0))
        out.append((f"fingers_tip_{s}", f"fingers_mid_{s}", joint("03"), f"fingers_{s}", "copy", 0.7))
        out.append((f"thumb_tip_{s}", f"thumb_{s}", athlete.mh.rig_joint(vertices, f"thumb_03_{s}"), f"thumb_{s}", "copy", 1.0))
    return out


def curl_shares(athlete):
    """How much of each base vertex's finger and thumb weight belongs to the outer joints."""
    raw, count = athlete.mh.raw_weights, len(athlete.mh.base.vertices)

    def total(bones):
        out = np.zeros(count)
        for bone in bones:
            for index, weight in raw.get(bone) or []:
                out[int(index)] += weight
        return out

    out = {}
    for s in "lr":
        joints = [total(f"{f}_{k}_{s}" for f in FINGERS) for k in ("01", "02", "03")]
        whole = np.maximum(sum(joints), 1e-6)
        out[f"fingers_mid_{s}"], out[f"fingers_tip_{s}"] = joints[1] / whole, joints[2] / whole
        tip = total([f"thumb_03_{s}"])
        out[f"thumb_tip_{s}"] = tip / np.maximum(tip + total([f"thumb_01_{s}", f"thumb_02_{s}"]), 1e-6)
    return out


def full_weights(names, w, v, athlete, hand=False):
    """Moves shared joint weight onto the half-angle bones. `w` covers `names`.

    `hand` also spreads the fingers over their three joints; gloves bend as one piece.
    """
    w = w.copy()
    column = {n: i for i, n in enumerate(names)}
    if hand:
        near = Nearest(athlete.vertices[: athlete.mh.body_count])
        for name, share in curl_shares(athlete).items():
            knuckle = column[name.replace("_mid", "").replace("_tip", "")]
            moved = w[:, knuckle] * near.blend(v, share[: athlete.mh.body_count], 3)
            w[:, column[name]] = moved
        for s in "lr":
            w[:, column[f"fingers_{s}"]] -= w[:, column[f"fingers_mid_{s}"]] + w[:, column[f"fingers_tip_{s}"]]
            w[:, column[f"thumb_{s}"]] -= w[:, column[f"thumb_tip_{s}"]]
        w = np.maximum(w, 0)
    for s in "lr":
        torso = [column[n] for n in ("spine_01", "spine_02", "spine_03", f"clavicle_{s}")]
        pairs = [
            ("elbow", [column[f"upperarm_{s}"]], [column[f"lowerarm_{s}"]]),
            ("knee", [column[f"thigh_{s}"]], [column[f"calf_{s}"]]),
            ("hip", [column["pelvis"], column["spine_01"]], [column[f"thigh_{s}"]]),
            ("shoulder", torso, [column[f"upperarm_{s}"]]),
        ]
        for name, upper, lower in pairs:
            a, b = w[:, upper].sum(1), w[:, lower].sum(1)
            shared = np.minimum(a, b)
            for part, total in ((upper, a), (lower, b)):
                w[:, part] *= (1 - shared / np.maximum(total, 1e-9))[:, None]
            w[:, column[f"{name}_{s}"]] += 2 * shared
        a, b = athlete.joints[f"lowerarm_{s}"], athlete.joints[f"hand_{s}"]
        t = np.clip(((v - a) @ (b - a) / ((b - a) @ (b - a)) - 0.15) / 0.75, 0, 1)
        lower = w[:, column[f"lowerarm_{s}"]].copy()
        w[:, column[f"forearm_{s}"]] += lower * t
        w[:, column[f"lowerarm_{s}"]] = lower * (1 - t)
    return w


def top_four(w):
    order = np.argsort(-w, axis=1)[:, :4]
    value = np.take_along_axis(w, order, 1)
    value = np.where(value < 0.004, 0, value)
    return order, value / np.maximum(value.sum(1, keepdims=True), 1e-9)
