"""Reads a Rocketbox skeleton clip (GLB, 3ds Max Biped) as world positions and rotations."""

import json
import struct

import numpy as np

TYPES = {5126: "f4", 5125: "u4", 5123: "u2", 5122: "i2", 5121: "u1"}
WIDTHS = {"SCALAR": 1, "VEC3": 3, "VEC4": 4, "MAT4": 16}


def rotation_of(quats):
    x, y, z, w = np.moveaxis(quats / np.linalg.norm(quats, axis=-1, keepdims=True), -1, 0)
    rows = [
        1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w),
        2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w),
        2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y),
    ]  # fmt: skip
    return np.stack(rows, -1).reshape(quats.shape[:-1] + (3, 3))


def load(path, fps=30):
    """`(positions, axes)` by bone name, sampled evenly. Axes are unit columns."""
    data = open(path, "rb").read()
    size = struct.unpack("<I", data[12:16])[0]
    gltf = json.loads(data[20 : 20 + size])
    binary = data[20 + size + 8 :]

    def read(index):
        accessor = gltf["accessors"][index]
        view = gltf["bufferViews"][accessor["bufferView"]]
        width = WIDTHS[accessor["type"]]
        start = view.get("byteOffset", 0) + accessor.get("byteOffset", 0)
        kind = "<" + TYPES[accessor["componentType"]]
        flat = np.frombuffer(binary, kind, accessor["count"] * width, start)
        return flat.reshape(-1, width).astype(float)

    animation = gltf["animations"][0]
    samplers = animation["samplers"]
    seconds = max(read(s["input"])[-1, 0] for s in samplers)
    times = np.arange(0, seconds + 1e-4, 1 / fps)
    count = len(times)
    moving = {}
    for channel in animation["channels"]:
        sampler = samplers[channel["sampler"]]
        at, values = read(sampler["input"])[:, 0], read(sampler["output"])
        target = channel["target"]
        if target["path"] == "rotation":
            for i in range(1, len(values)):
                if values[i] @ values[i - 1] < 0:
                    values[i] *= -1
        columns = [np.interp(times, at, values[:, k]) for k in range(values.shape[1])]
        moving[target["node"], target["path"]] = np.stack(columns, -1)

    positions, axes = {}, {}

    def visit(index, origin, basis):
        node = gltf["nodes"][index]
        still = lambda name, rest: np.tile(np.array(node.get(name, rest), float), (count, 1))
        turn = moving.get((index, "rotation"), still("rotation", [0, 0, 0, 1]))
        offset = moving.get((index, "translation"), still("translation", [0, 0, 0]))
        where = origin + np.einsum("nij,nj->ni", basis, offset)
        frame = basis @ rotation_of(turn) * np.array(node.get("scale", [1, 1, 1]))
        name = node.get("name", str(index)).removeprefix("Bip01 ")
        positions[name] = where
        axes[name] = frame / np.linalg.norm(frame, axis=1, keepdims=True)
        for child in node.get("children", []):
            visit(child, where, frame)

    for root in gltf["scenes"][0]["nodes"]:
        visit(root, np.zeros((count, 3)), np.tile(np.eye(3), (count, 1, 1)))
    return positions, axes


SOMA = {
    "Hips": "Pelvis", "Chest": "Spine2", "Head": "Head",
    "Arm": "UpperArm", "ForeArm": "Forearm", "Hand": "Hand",
    "Leg": "Thigh", "Shin": "Calf", "Foot": "Foot", "ToeBase": "Toe0",
}  # fmt: skip


def load_soma(path):
    """A SOMA clip under the same names. Torso axes are x left, y up, z forward already."""
    data = np.load(path, allow_pickle=False)
    names = [str(name) for name in data["joint_names"]]
    parents, rest = data["joint_parents"], data["rest_joints"].astype(float)
    turns = data["poses"].astype(float)
    angle = np.linalg.norm(turns, axis=-1, keepdims=True)
    half = angle / 2
    quats = np.concatenate([turns / np.maximum(angle, 1e-9) * np.sin(half), np.cos(half)], -1)
    local = rotation_of(quats)
    positions, axes = {}, {}
    for j, name in enumerate(names):
        parent = names[parents[j]] if parents[j] >= 0 else None
        if parent is None:
            axes[name], positions[name] = local[:, j], data["transl"].astype(float)
            continue
        axes[name] = axes[parent] @ local[:, j]
        offset = rest[j] - rest[parents[j]]
        positions[name] = positions[parent] + np.einsum("nij,j->ni", axes[parent], offset)
    found, frames = {}, {}
    for name in names:
        side = next((s for s in ("Left", "Right") if name.startswith(s)), "")
        bone = SOMA.get(name.removeprefix(side))
        if not bone:
            continue
        ours = f"{side[0]} {bone}" if side else bone
        found[ours], frames[ours] = positions[name], axes[name]
        if bone == "Hand":
            # Arms straight out, palms down in the rest pose: columns become fingers, palm.
            out = 1 if side == "Left" else -1
            basis = np.array([[out, 0, 0], [0, -1, 0], [0, 0, -out]], float).T
            frames[ours] = axes[name] @ basis
    return found, frames
