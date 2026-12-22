"""The reference athlete that uniforms are cut for, and access to its mesh groups."""

import json
from pathlib import Path

import numpy as np
from makehuman import MakeHuman

REST = Path(__file__).resolve().parents[3] / "src/features/broadcast/motion/skeletonRest.json"
REFERENCE = {"muscle": 0.80, "weight": 0.56}

# Shape changes a character can blend. Builds move the whole figure; faces only the head.
BUILDS = {
    "heavy": {"muscle": 0.66, "weight": 0.98},
    "lean": {"muscle": 0.66, "weight": 0.22},
    "power": {"muscle": 1.0, "weight": 0.80},
}
FACES = {
    "african": {"race": (1, 0, 0)},
    "asian": {"race": (0, 1, 0)},
    "caucasian": {"race": (0, 0, 1)},
    "older": {"age": 0.55},
    "full": {"details": {"head/head-fat-incr": 0.9, "cheek/?-cheek-volume-incr": 0.5}},
    "square": {"details": {"head/head-square": 0.7, "chin/chin-width-incr": 0.5}},
    "long": {"details": {"head/head-rectangular": 0.6, "chin/chin-height-incr": 0.5}},
    "narrow": {"details": {"head/head-invertedtriangular": 0.6, "chin/chin-width-decr": 0.4}},
    "nose_wide": {"details": {"nose/nose-scale-horiz-incr": 0.8, "nose/nose-flaring-incr": 0.4}},
    "nose_long": {"details": {"nose/nose-scale-vert-incr": 0.6, "nose/nose-scale-depth-incr": 0.5}},
    "nose_hump": {"details": {"nose/nose-hump-incr": 0.8, "nose/nose-point-down": 0.4}},
    "cheekbones": {"details": {"cheek/?-cheek-bones-incr": 0.9, "cheek/?-cheek-inner-decr": 0.6}},
    "chin": {"details": {"chin/chin-prominent-incr": 0.8, "chin/chin-cleft-incr": 0.6}},
    "mouth_wide": {"details": {"mouth/mouth-scale-horiz-incr": 0.7}},
    "lips_full": {"details": {"mouth/mouth-lowerlip-volume-incr": 0.8, "mouth/mouth-upperlip-volume-incr": 0.8}},
    "eyes_deep": {"details": {"eyes/?-eye-bag-incr": 0.6, "eyes/?-eye-push1-in": 0.4}},
    "brow": {"details": {"eyebrows/eyebrows-trans-forward": 0.8, "eyebrows/eyebrows-angle-down": 0.5}},
}
MORPHS = [*BUILDS, *FACES]


def both_sides(details):
    out = {}
    for name, value in details.items():
        for side in "lr" if "?" in name else ("",):
            out[name.replace("?", side)] = value
    return out


class Athlete:
    def __init__(self, data, **shape):
        self.mh = MakeHuman(Path(data))
        rest = json.loads(REST.read_text())
        self.joints = {k: np.array(b["position"]) for k, b in rest["bones"].items()}
        self.parents = {k: b["parent"] for k, b in rest["bones"].items()}
        self.hands = rest["hands"]
        self.vertices = self.conform(self.mh.shape(**(REFERENCE | shape)))

    def morphs(self):
        """(vertices, morphs, 3) offsets from the reference athlete, in MORPHS order."""
        out = np.zeros((len(self.vertices), len(MORPHS), 3))
        height = self.vertices[:, 1]
        head = np.clip((height - 1.50) / 0.09, 0, 1) * (np.abs(self.vertices[:, 0]) < 0.14)
        for i, name in enumerate(MORPHS):
            change = dict(BUILDS.get(name) or FACES[name])
            if "details" in change:
                change["details"] = both_sides(change["details"])
            delta = self.conform(self.mh.shape(**(REFERENCE | change))) - self.vertices
            out[:, i] = delta if name in BUILDS else delta * head[:, None]
        return out

    def group(self, *names):
        return [f for f, g in zip(self.mh.base.faces, self.mh.base.face_groups) if g in names]

    def bone_weights(self):
        """Dense (vertices, bones) matrix for the contract's bones, fingers merged."""
        names = list(self.joints)
        out = np.zeros((len(self.mh.base.vertices), len(names)))
        for bone, rows in self.mh.raw_weights.items():
            if not rows:
                continue
            stem, side = bone.split("_")[0], bone[-1]
            target = {"index": "fingers", "middle": "fingers", "ring": "fingers", "pinky": "fingers", "thumb": "thumb"}
            name = f"{target[stem]}_{side}" if stem in target else bone
            index = np.array([r[0] for r in rows], int)
            np.add.at(out[:, names.index(name)], index, [r[1] for r in rows])
        total = out.sum(axis=1, keepdims=True)
        return np.where(total > 1e-6, out / np.maximum(total, 1e-6), 0)

    def conform(self, raw):
        """Moves a body onto the shared joints so every build fits one skeleton."""
        v = self.mh.to_metres(raw)
        own = self.mh.joints(v)
        names = list(self.joints)
        w = self.bone_weights()
        shift = np.zeros_like(v)
        for i, name in enumerate(names):
            child = next((c for c in names if self.parents[c] == name and c[:5] != "thumb"), None)
            offset = np.tile(self.joints[name] - own[name], (len(v), 1))
            if child:  # stretch along the bone so both of its ends land on their joints
                axis = own[child] - own[name]
                t = np.clip((v - own[name]) @ axis / (axis @ axis), 0, 1)[:, None]
                offset = offset * (1 - t) + (self.joints[child] - own[child]) * t
            shift += w[:, i : i + 1] * offset
        return v + shift
