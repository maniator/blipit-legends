"""Reads a Microsoft Rocketbox person from a GLB and folds their skeleton into the crowd's."""

import io
import json
import struct
from dataclasses import dataclass, field

import numpy as np
from PIL import Image

from skeleton import INDEX, about, unit

KIND = {5120: "i1", 5121: "u1", 5122: "i2", 5123: "u2", 5125: "u4", 5126: "f4"}
WIDTH = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}
OWNERS = {
    "Pelvis": "pelvis", "Spine": "spine_01", "Spine1": "spine_02", "Spine2": "spine_03", "Neck": "neck_01",
}  # fmt: skip
LIMBS = [("Clavicle", "clavicle"), ("UpperArm", "upperarm"), ("Forearm", "lowerarm"), ("Hand", "hand"),
         ("Thigh", "thigh"), ("Calf", "calf"), ("Foot", "foot"), ("Toe", "foot")]  # fmt: skip
EXTRA = {"middle_01": "Finger2", "index_01": "Finger1", "pinky_01": "Finger4", "ball": "Toe0",
         "fingers": "Finger2", "tips": "Finger21", "thumb": "Finger0"}  # fmt: skip


@dataclass
class Surface:
    """One material's triangles. `moves` holds how far each point goes for a full face shape."""

    name: str
    positions: np.ndarray
    normals: np.ndarray
    uv: np.ndarray
    triangles: np.ndarray
    weights: np.ndarray
    picture: Image.Image
    moves: dict = field(default_factory=dict)


def owner(bone):
    """Crowd bone that a Rocketbox bone belongs to. Everything on the face follows the head."""
    name = bone.removeprefix("Bip01 ")
    if name in OWNERS:
        return OWNERS[name]
    side, _, rest = name.partition(" ")
    if side in "LR":
        if rest.startswith("Finger"):
            finger, joint = rest[6], rest[7:]
            part = "thumb" if finger == "0" else "tips" if joint else "fingers"
            return f"{part}_{side.lower()}"
        for start, ours in LIMBS:
            if rest.startswith(start):
                return f"{ours}_{side.lower()}"
    return "head"


class Person:
    def __init__(self, path):
        raw = path.read_bytes()
        size = struct.unpack("<I", raw[12:16])[0]
        self.doc, self.raw = json.loads(raw[20 : 20 + size]), raw[28 + size :]
        mesh, skin = self.doc["meshes"][0], self.doc["skins"][0]
        names = [self.doc["nodes"][n]["name"] for n in skin["joints"]]
        bind = self._read(skin["inverseBindMatrices"]).reshape(-1, 4, 4).transpose(0, 2, 1)
        self.at = {n.removeprefix("Bip01 "): np.linalg.inv(m.astype(float))[:3, 3] for n, m in zip(names, bind)}
        self.names = [n.removeprefix("Bip01 ") for n in names]
        self.columns = np.array([INDEX[owner(n)] for n in names])
        self.closed = self._closed_fingers()
        self.shapes = mesh["extras"]["targetNames"]
        self.surfaces = [self._surface(p) for p in mesh["primitives"]]

    def _closed_fingers(self):
        """The photographed hands are spread. Turns each finger next to its neighbour and nearly
        straight, so that one hinge can bend all four: a list of (bones, turn, about which point)."""
        out = []
        for side in "LR":
            at = lambda name: self.at[f"{side} {name}"]
            along = unit(at("Finger2") - at("Hand"))
            across = at("Finger1") - at("Finger4")
            thumbward = unit(across - along * (across @ along))
            palm = np.cross(thumbward, along) * (1 if side == "R" else -1)
            for finger, spread in zip("1234", (1.5, 0, -1.5, -3)):
                name = f"Finger{finger}"
                bones = [f"{side} {name}{j}" for j in ("", "1", "2")]
                for i, bend in ((0, 6), (1, 12)):
                    now = unit(at(name + "12"[i]) - (at(name) if i == 0 else at(name + "1")))
                    tilt, lean = np.radians(bend), np.radians(spread)
                    wanted = unit(along * np.cos(tilt) + palm * np.sin(tilt) + thumbward * np.sin(lean))
                    if i == 1:
                        wanted = out[-1][1].T @ wanted
                    turn = about(np.cross(now, wanted), np.degrees(np.arccos(np.clip(now @ wanted, -1, 1))))
                    out.append((bones[i:], turn, self.at[bones[i]]))
        # From the tips inwards, so that each turn is about a joint that has not moved yet.
        pairs = [out[i : i + 2] for i in range(0, len(out), 2)]
        for (bones, turn, centre), _ in pairs:
            for bone in bones[1:]:
                self.at[bone] = turn @ (self.at[bone] - centre) + centre
        return [turn for pair in pairs for turn in reversed(pair)]

    def _close(self, positions, normals, joints, share):
        """Applies `closed` to skin, given each point's source bones and weights."""
        for bones, turn, centre in self.closed:
            which = np.isin(joints, [self.names.index(b) for b in bones])
            amount = (share * which).sum(1)[:, None]
            positions += amount * ((positions - centre) @ turn.T + centre - positions)
            normals += amount * (normals @ turn.T - normals)

    def _view(self, index):
        view = self.doc["bufferViews"][index]
        start = view.get("byteOffset", 0)
        return self.raw[start : start + view["byteLength"]], view.get("byteStride")

    def _read(self, index):
        a = self.doc["accessors"][index]
        kind, width, count = np.dtype(KIND[a["componentType"]]), WIDTH[a["type"]], a["count"]
        if "bufferView" in a:
            data, stride = self._view(a["bufferView"])
            row = np.dtype((kind, width))
            table = np.ndarray(count, row, data, a.get("byteOffset", 0), stride or row.itemsize)
            values = np.array(table).reshape(count, width)
        else:
            values = np.zeros((count, width), kind)
        if "sparse" in a:
            s = a["sparse"]
            where, _ = self._view(s["indices"]["bufferView"])
            which = np.frombuffer(where, KIND[s["indices"]["componentType"]], s["count"], s["indices"].get("byteOffset", 0))
            data, _ = self._view(s["values"]["bufferView"])
            values[which] = np.frombuffer(data, kind, s["count"] * width, s["values"].get("byteOffset", 0)).reshape(-1, width)
        return values / np.iinfo(kind).max if a.get("normalized") else values

    def _surface(self, p):
        at, material = p["attributes"], self.doc["materials"][p["material"]]
        weights = np.zeros((self.doc["accessors"][at["POSITION"]]["count"], len(INDEX)))
        share = self._read(at["WEIGHTS_0"]).astype(float)
        share /= share.sum(1, keepdims=True)
        joints = self._read(at["JOINTS_0"])
        for k, column in enumerate(joints.T):
            np.add.at(weights, (np.arange(len(weights)), self.columns[column]), share[:, k])
        positions, normals = (self._read(at[k]).astype(float) for k in ("POSITION", "NORMAL"))
        self._close(positions, normals, joints, share)
        texture = material["pbrMetallicRoughness"]["baseColorTexture"]["index"]
        image = self.doc["images"][self.doc["textures"][texture]["source"]]
        return Surface(
            material["name"].split("_")[-1],
            positions,
            normals,
            self._read(at["TEXCOORD_0"]).astype(float),
            self._read(p["indices"]).reshape(-1, 3).astype(np.uint32),
            weights,
            Image.open(io.BytesIO(self._view(image["bufferView"])[0])),
            {name: self._read(p["targets"][self.shapes.index(name)]["POSITION"]).astype(float)
             for name in ("AK_25_JawOpen", "AK_38_MouthPucker")},
        )  # fmt: skip

    def joints(self):
        """Rest positions under the crowd's bone names."""
        out = {ours: self.at[theirs] for theirs, ours in OWNERS.items()}
        out["head"] = self.at["Head"]
        for side in "LR":
            end = "_" + side.lower()
            for theirs, ours in LIMBS:
                if theirs != "Toe":
                    out[ours + end] = self.at[f"{side} {theirs}"]
            for ours, theirs in EXTRA.items():
                out[ours + end] = self.at[f"{side} {theirs}"]
        # The ball of the foot is measured on the skin in the crowd's own bodies, just above it.
        for end in ("_l", "_r"):
            out["ball" + end] = out["ball" + end] * [1, 0, 1] + [0, self.floor() + 0.022, 0]
        return out

    def floor(self):
        return min(s.positions[:, 1].min() for s in self.surfaces)
