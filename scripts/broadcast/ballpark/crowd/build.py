"""Bakes spectators into `public/broadcast/ballpark/crowd.bin`.

    pip download anny==0.6.2 --no-deps -d /tmp/anny
    pip install numpy==2.* scipy fast-simplification
    python build.py /tmp/anny/anny-0.6.2-py3-none-any.whl

Layout: "BLPC", uint32 header length, JSON header, then the arrays the header points to, each
aligned to four bytes. The same wheel always produces the same file.
"""

import json
import pathlib
import struct
import sys

import fast_simplification
import numpy as np
from scipy.spatial import cKDTree

import mouth
from body import PART, PARTS, build, compact, normals_of
from cast import CAST
from mpfb import Library
from poses import SEAT_HEIGHT, key_poses
from skeleton import BONES, INDEX, Solver

WHEEL_SHA256 = "bad70bdc2be0dfa9880d60129c3a1339678f08f493184f637dc2825c3e27b8d2"
OUT = pathlib.Path(__file__).resolve().parents[4] / "public/broadcast/ballpark/crowd.bin"
UNITS_PER_METRE = 8192
# Triangles kept per level of detail, near to far. Other parts are generated at each level.
BUDGET = {
    "suit": (1900, 300, 96, 48), "skin": (1600, 150, 999, 999), "hand": (460, 44, 0, 0),
    "eye": (999, 0, 0, 0), "cup": (99, 18, 0, 0), "phone": (12, 12, 0, 0),
    "snack": (99, 0, 0, 0), "finger": (99, 28, 14, 0), "tray": (12, 12, 12, 12),
}  # fmt: skip


def simplify(p, t, wanted):
    if wanted >= len(t):
        return p, t
    q, u = fast_simplification.simplify(
        p.astype(np.float32), t.astype(np.int32), target_count=max(4, wanted), agg=4
    )
    return compact(np.asarray(q, float), np.asarray(u).reshape(-1, 3))


def opened(piece):
    return mouth.dropped(piece.positions, piece.level, *piece.face)


def reduced(piece, wanted):
    """A lighter version of a piece, and the closest original points to each of its own.

    Faces are reduced with the mouth open and enlarged, so the lips stay apart and keep their shape.
    """
    if not piece.face:
        p, t = simplify(piece.positions, piece.triangles, wanted)
        return p, t, cKDTree(piece.positions).query(p, k=min(3, len(piece.positions)))
    centre = piece.face[0]
    ajar = piece.positions + opened(piece)
    p, t = simplify(mouth.magnify(ajar, centre), piece.triangles, wanted)
    p = mouth.magnify(p, centre, back=True)
    return p, t, cKDTree(ajar).query(p, k=3)


def lod(pieces, level):
    columns, faces, start = [], [], 0
    for piece in pieces:
        wanted = BUDGET.get(piece.part, (999,) * 4)[level]
        if not wanted:
            continue
        p, t, near = reduced(piece, wanted)
        share = 1 / (near[0] + 1e-5)
        share /= share.sum(1, keepdims=True)
        mix = lambda values: np.einsum("vk,vk->v", values[near[1]], share)
        weights = np.einsum("vkb,vk->vb", piece.weights[near[1]], share)
        if piece.face:
            p = p - np.stack([mix(gap) for gap in opened(piece).T], 1)
        order = np.argsort(-weights, axis=1)[:, :2]
        pair = np.take_along_axis(weights, order, 1)
        level_at = mix(piece.level) if piece.level is not None else np.ones(len(p))
        columns.append(dict(
            position=p, normal=smooth(piece, mix), part=np.full(len(p), PART[piece.part]),
            bones=order, weight=pair[:, 0] / pair.sum(1), along=mix(piece.along),
            tint=mix(piece.tint), level=level_at,
        ))  # fmt: skip
        faces.append(t + start)
        start += len(p)
    joined = {k: np.concatenate([c[k] for c in columns]) for k in columns[0]}
    return joined, np.concatenate(faces)


def smooth(piece, mix):
    """Normals of the detailed surface, so simplified faces and cloth still shade softly."""
    detailed = normals_of(piece.positions, piece.triangles)
    n = np.stack([mix(detailed[:, i]) for i in range(3)], axis=1)
    return n / np.maximum(1e-9, np.linalg.norm(n, axis=1))[:, None]


def pack(v):
    byte = lambda x: np.clip(np.round(x * 255), 0, 255).astype(np.uint8)
    position = np.zeros((len(v["position"]), 4), np.int16)
    position[:, :3] = np.round(v["position"] * UNITS_PER_METRE)
    position[:, 3] = v["part"] + 32 * byte(v["level"]).astype(int)
    normal = np.zeros((len(position), 4), np.int8)
    normal[:, :3] = np.round(v["normal"] * 127)
    normal[:, 3] = np.round(v["tint"] * 127)
    skin = np.stack([v["bones"][:, 0], v["bones"][:, 1], byte(v["weight"]), byte(v["along"])], 1)
    return position, normal, skin.astype(np.uint8)


def solver_for(pieces, joints, face):
    solver = Solver(joints)
    solver.face = face
    suit = pieces[0].positions
    level = joints["spine_03"][1] + 0.05
    band = (np.abs(suit[:, 1] - level) < 0.05) & (np.abs(suit[:, 0]) < 0.05)
    solver.sternum = np.array([0, level, suit[band, 2].max()])
    return solver


class Writer:
    def __init__(self):
        self.blobs, self.size = [], 0

    def add(self, array):
        raw = array.tobytes()
        raw += b"\0" * (-len(raw) % 4)
        at, self.size = self.size, self.size + len(raw)
        self.blobs.append(raw)
        return at


def main(wheel):
    library = Library(wheel)
    if library.sha256 != WHEEL_SHA256:
        sys.exit(f"Unexpected wheel {library.sha256}")
    out, bodies, matrices, names = Writer(), [], [], None
    for spec in CAST:
        detail, joints, face, eye, lips = build(library, spec)
        solver = solver_for(detail[0], joints, face)
        poses = key_poses(solver)
        names = names or list(poses)
        matrices += [solver.place(pose)[0] for pose in poses.values()]
        levels = []
        for i, pieces in enumerate(detail):
            v, faces = lod(pieces, i)
            position, normal, skin = pack(v)
            levels.append(dict(
                vertices=len(position), triangles=len(faces), position=out.add(position),
                normal=out.add(normal), skin=out.add(skin), index=out.add(faces.astype(np.uint16)),
            ))  # fmt: skip
        at = lambda point: [round(float(x), 4) for x in point]
        bodies.append(dict(
            name=spec["name"], stature=spec["stature"], neck=at(joints["neck_01"]),
            eye=at(eye), mouth=at(lips), lods=levels,
        ))  # fmt: skip
        print(spec["name"], [(l["vertices"], l["triangles"]) for l in levels])
    texture = np.array(matrices).reshape(len(CAST) * len(names), len(BONES) * 3, 4)
    header = dict(
        version=3, unitsPerMetre=UNITS_PER_METRE, seatHeight=SEAT_HEIGHT, parts=PARTS,
        bones=len(BONES), headBones=[INDEX["neck_01"], INDEX["head"]], poses=names,
        matrices=out.add(texture.astype(np.float16)), bodies=bodies,
    )  # fmt: skip
    text = json.dumps(header, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_bytes(b"BLPC" + struct.pack("<I", len(text)) + text + b"".join(out.blobs))
    print(OUT, round(OUT.stat().st_size / 1e6, 2), "MB")


if __name__ == "__main__":
    main(sys.argv[1])
