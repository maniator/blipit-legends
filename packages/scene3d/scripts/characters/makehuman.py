"""Reads MakeHuman's CC0 base mesh, shape targets and game rig from the `anny` wheel.

Everything is returned y-up, facing +z, the figure's left at +x, in metres.
"""

import gzip
import json
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

import numpy as np

DECIMETRE = 0.1
STATURE = 1.815
# Bare soles rest this far above the ground because every figure wears cleats.
SOLE = 0.018
STATURE_BODY_VERTS = 13380

FINGERS = ("index", "middle", "ring", "pinky")
# The contract's bones, then helper bones that only the renderer knows about.
CONTRACT = (
    "pelvis spine_01 spine_02 spine_03 neck_01 head "
    "clavicle_l upperarm_l lowerarm_l hand_l clavicle_r upperarm_r lowerarm_r hand_r "
    "thigh_l calf_l foot_l ball_l thigh_r calf_r foot_r ball_r "
    "fingers_l fingers_r thumb_l thumb_r"
).split()
PARENT = {
    "pelvis": None, "spine_01": "pelvis", "spine_02": "spine_01", "spine_03": "spine_02",
    "neck_01": "spine_03", "head": "neck_01",
}  # fmt: skip
for s in "lr":
    PARENT |= {
        f"clavicle_{s}": "spine_03", f"upperarm_{s}": f"clavicle_{s}",
        f"lowerarm_{s}": f"upperarm_{s}", f"hand_{s}": f"lowerarm_{s}",
        f"thigh_{s}": "pelvis", f"calf_{s}": f"thigh_{s}", f"foot_{s}": f"calf_{s}",
        f"ball_{s}": f"foot_{s}", f"fingers_{s}": f"hand_{s}", f"thumb_{s}": f"hand_{s}",
    }  # fmt: skip


@dataclass
class Base:
    vertices: np.ndarray
    faces: list
    face_uvs: list
    face_groups: list
    uvs: np.ndarray
    cubes: dict


class MakeHuman:
    body_count = STATURE_BODY_VERTS  # later vertices are helper geometry

    def __init__(self, data: Path):
        self.root = Path(data) / "mpfb2"
        licence = (self.root / "LICENSE.md").read_text()
        assert "CC0 1.0 Universal" in licence, "unexpected licence for the MakeHuman data"
        self.base = self._read_obj()
        self.rig = json.loads((self.root / "rigs/standard/rig.game_engine.json").read_text())
        weights = json.loads((self.root / "rigs/standard/weights.game_engine.json").read_text())
        assert weights["license"] == "CC0"
        self.raw_weights = weights["weights"]

    def _read_obj(self) -> Base:
        vertices, uvs, faces, face_uvs, groups, cubes = [], [], [], [], [], {}
        group = ""
        for line in (self.root / "3dobjs/base.obj").read_text().splitlines():
            part = line.split()
            if not part:
                continue
            if part[0] == "v":
                vertices.append([float(x) for x in part[1:4]])
            elif part[0] == "vt":
                uvs.append([float(x) for x in part[1:3]])
            elif part[0] == "g":
                group = part[1]
            elif part[0] == "f":
                corner = [c.split("/") for c in part[1:]]
                index = [int(c[0]) - 1 for c in corner]
                if group.startswith("joint-"):
                    cubes.setdefault(group, set()).update(index)
                    continue
                faces.append(index)
                face_uvs.append([int(c[1]) - 1 for c in corner] if len(corner[0]) > 1 and corner[0][1] else None)
                groups.append(group)
        cubes = {k: sorted(v) for k, v in cubes.items()}
        return Base(np.array(vertices), faces, face_uvs, groups, np.array(uvs), cubes)

    @lru_cache(maxsize=None)
    def target(self, name: str) -> tuple[np.ndarray, np.ndarray]:
        with gzip.open(self.root / "targets" / f"{name}.target.gz", "rt") as handle:
            rows = [r.split() for r in handle if r.strip() and not r.startswith("#")]
        return np.array([int(r[0]) for r in rows], int), np.array([[float(x) for x in r[1:4]] for r in rows], float).reshape(-1, 3)

    def shape(self, muscle=0.75, weight=0.5, height=0.5, age=0.0, race=(1 / 3, 1 / 3, 1 / 3), details=None):
        """Adult male in decimetres. `race` weighs (african, asian, caucasian)."""
        out = self.base.vertices.copy()

        def add(name, value):
            if value:
                index, delta = self.target(name)
                out[index] += delta * value

        def split(value, low, mid, high):
            if value < 0.5:
                return {low: 1 - value * 2, mid: value * 2}
            return {mid: 2 - value * 2, high: value * 2 - 1}

        muscles = split(muscle, "minmuscle", "averagemuscle", "maxmuscle")
        weights = split(weight, "minweight", "averageweight", "maxweight")
        for years, share in (("young", 1 - age), ("old", age)):
            for people, part in zip(("african", "asian", "caucasian"), race):
                add(f"macrodetails/{people}-male-{years}", share * part)
            for m, mv in muscles.items():
                for w, wv in weights.items():
                    k = share * mv * wv
                    add(f"macrodetails/universal-male-{years}-{m}-{w}", k)
                    if k:
                        add(f"macrodetails/proportions/male-{years}-{m}-{w}-idealproportions", k * 0.6)
                        tall = "maxheight" if height > 0.5 else "minheight"
                        add(f"macrodetails/height/male-{years}-{m}-{w}-{tall}", k * abs(height - 0.5) * 2)
        for name, value in (details or {}).items():
            add(name, value)
        return out

    def to_metres(self, vertices: np.ndarray) -> np.ndarray:
        body = vertices[:STATURE_BODY_VERTS]
        low, high = body[:, 1].min(), body[:, 1].max()
        k = STATURE / (high - low)
        out = (vertices - [0, low, 0]) * k
        out[:, 1] += SOLE
        return out

    def rig_joint(self, vertices: np.ndarray, bone: str, end="head") -> np.ndarray:
        return vertices[self.base.cubes[self.rig[bone][end]["cube_name"]]].mean(axis=0)

    def joints(self, v: np.ndarray) -> dict[str, np.ndarray]:
        out = {}
        for name in CONTRACT:
            side = name[-1]
            if name.startswith("fingers"):
                out[name] = np.mean([self.rig_joint(v, f"{f}_01_{side}") for f in FINGERS], axis=0)
            elif name.startswith("thumb"):
                out[name] = self.rig_joint(v, f"thumb_01_{side}")
            else:
                out[name] = self.rig_joint(v, name)
        for name in list(out):  # exact left-right symmetry
            if name.endswith("_l"):
                r = name[:-1] + "r"
                left = (out[name] + out[r] * [-1, 1, 1]) / 2
                out[name], out[r] = left, left * [-1, 1, 1]
            elif not name.endswith("_r"):
                out[name] = out[name] * [0, 1, 1]
        return out
