"""Bakes photographed spectators into `crowd.bin`, `faces.webp` and `cloth.webp`, and the people who
sit nearest a viewer in the stands into `neighbours.bin`, `neighbours-faces.webp` and
`neighbours-cloth.webp`.

    pip install numpy==2.* scipy pillow meshoptimizer==0.2.30a0
    python build.py <folder of Rocketbox GLB files>

The GLB files are the `engine/` versions from huggingface.co/datasets/codepawl/rocketbox-avatars-glb,
made from github.com/microsoft/Microsoft-Rocketbox (MIT, Copyright (c) 2020 Microsoft).

Layout of `crowd.bin`: "BLPC", uint32 header length, JSON header, then a gzip stream of the arrays
the header points to. Each array holds steps from one row to the next, see `packed`.
"""

import ctypes
import gzip
import json
import pathlib
import struct
import sys
from multiprocessing import Pool

import meshoptimizer
import numpy as np
from PIL import Image
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

import headwear
import pictures
from cast import CAST, NEIGHBOURS
from headwear import Skull, outward
from poses import SEAT_HEIGHT, key_poses
from rocketbox import Person
from skeleton import BONES, INDEX, Solver, along

OUT = pathlib.Path(__file__).resolve().parents[3] / "public/broadcast/ballpark"
UNITS_PER_METRE = 8192
GAPE = 0.05
"""Farthest a point of the face can move, in metres."""

# The 0.2.30a0 package leaves these undeclared, so its own calls fail on the error argument.
_library = meshoptimizer.simplifier.lib
_P, _N, _F = ctypes.c_void_p, ctypes.c_size_t, ctypes.c_float
_library.meshopt_simplifyWithAttributes.argtypes = [_P, _P, _N, _P, _N, _N, _P, _N, _P, _N, _P, _N, _F, ctypes.c_uint, _P]
_library.meshopt_simplifySloppy.argtypes = [_P, _P, _N, _P, _N, _N, _N, _F, _P]

PARTS = {"cap": 7, "brim": 8, "shades": 9, "cup": 10, "phone": 11, "snack": 12, "finger": 13, "tray": 14,
         "head": 16, "body": 17, "opacity": 18}  # fmt: skip
# Triangles of head, body and loose hair at each level of detail, near to far.
BUDGETS = [
    dict(head=1400, body=1900, opacity=360),
    dict(head=340, body=380, opacity=110),
    dict(head=70, body=120, opacity=0),
    dict(head=30, body=60, opacity=0),
]
CAPS = [((9, 28), (4, 13)), ((4, 9), (2, 5)), None, None]
PROPS = [("cup", "phone", "snack", "finger"), ("cup", "phone", "finger", "tray"), ("phone", "finger"), ()]


def simplify(s, wanted):
    """Keeps original points, so pictures, weights and face shapes still fit exactly."""
    t = s.triangles.reshape(-1)
    if wanted * 3 >= len(t):
        return s.triangles
    p = s.positions.astype(np.float32)
    looks = np.concatenate([s.normals * 0.5, s.uv], 1).astype(np.float32)
    # On a face the photograph matters more than the shape: stretched eyes show at once.
    picture = 2.5 if s.name == "head" else 0.6
    out = np.zeros_like(t)
    n = meshoptimizer.simplify_with_attributes(
        out, t, p, looks, np.array([0.5, 0.5, 0.5, picture, picture], np.float32),
        target_index_count=wanted * 3, target_error=1.0,
    )  # fmt: skip
    # Seams in the picture can stop it early.
    if n > wanted * 3 * 1.35:
        return distant(s, wanted)
    return out[:n].reshape(-1, 3)


def distant(s, wanted):
    """Few triangles for far away. Each piece of the picture is reduced on its own, or its colours
    would smear into the next piece."""
    p, t = s.positions.astype(np.float32), s.triangles
    n = len(p)
    links = coo_matrix((np.ones(len(t) * 2), (t[:, [0, 1]].ravel(), t[:, [1, 2]].ravel())), (n, n))
    piece = connected_components(links, directed=False)[1][t[:, 0]]
    area = np.linalg.norm(np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]]), axis=1)
    share = np.bincount(piece, area) / area.sum()
    kept = []
    for i in np.flatnonzero(share > 0.004):
        part, best = t[piece == i], None
        budget = max(4, round(wanted * share[i]))
        for allowed in range(budget, budget * 4, 2):
            out = np.zeros(part.size, np.uint32)
            count = meshoptimizer.simplify_sloppy(
                out, part.reshape(-1), p, target_index_count=min(allowed * 3, part.size), target_error=1.0
            )
            if best is not None and count > budget * 3.9:
                break
            if count:
                best = out[:count].reshape(-1, 3)
        if best is not None:
            kept.append(best)
    return np.concatenate(kept)


class Fan:
    def __init__(self, folder, spec):
        self.person = Person(folder / f"{spec['name']}.glb")
        # A few wear glasses, too fine to draw.
        self.person.surfaces = [s for s in self.person.surfaces if s.name in PARTS]
        self.caps = spec.get("cap", False)
        self.joints = self.person.joints()
        at = self.person.at
        self.eyes = np.array([at["LEye"], at["REye"]])
        self.lips = (at["MUpperLip"] + at["MBottomLip"]) / 2
        everyone = np.concatenate([s.positions for s in self.person.surfaces])
        self.stature = float(np.ptp(everyone[:, 1]))
        collar = self.joints["neck_01"][1] + 0.02
        marks = [self.person.floor(), self.joints["foot_l"][1], self.joints["pelvis"][1] - 0.02, collar]
        self.level = lambda p: np.interp(p[:, 1], marks, [0, 0.1, 0.5, 1])
        self.size = np.linalg.norm(self.joints["head"][1] - everyone[:, 1].max()) / 0.235
        self.skull = self._skull()
        for s in self.person.surfaces:
            if s.name == "opacity":
                # Loose hair is flat sheets at all angles. Lit as one round head, it looks like hair.
                out = s.positions - self.skull.centre
                s.normals = out / np.linalg.norm(out, axis=1, keepdims=True)

    def _skull(self):
        head = next(s for s in self.person.surfaces if s.name == "head").positions
        head = head[head[:, 1] > self.joints["head"][1]]
        crown = head[:, 1].max()
        centre = np.array([0, crown - 0.115 * self.size, (self.eyes[0][2] + head[:, 2].min()) / 2])
        return Skull(centre + (head - centre) * 0.955, centre)

    def solver(self):
        surface = next(s for s in self.person.surfaces if s.name == "body")
        body = surface.positions
        solver = Solver(self.joints, (body, surface.weights))
        solver.face = self.lips - [0, 0, 0.02]
        solver.crown = self.skull.centre
        level = self.joints["spine_03"][1] + 0.05
        band = (np.abs(body[:, 1] - level) < 0.06) & (np.abs(body[:, 0]) < 0.06)
        solver.sternum = np.array([0, level, body[band, 2].max()])
        return solver

    def along(self, s):
        out = np.zeros(len(s.positions))
        for side in ("_l", "_r"):
            for chain in (["upperarm", "lowerarm", "hand"], ["thigh", "calf", "foot"]):
                bones = [b + side for b in chain]
                if chain[-1] == "hand":
                    bones += [b + side for b in ("fingers", "tips", "thumb")]
                on = s.weights[:, [INDEX[b] for b in bones]].sum(1) > 0.5
                out[on] = along(s.positions[on], self.joints, side, chain)
        return out

    def under_cap(self, p):
        """How much of a cap covers a point of the head: 1 well inside it, 0 below its edge."""
        d = p - self.skull.centre
        down = np.arccos(np.clip(d[:, 1] / np.linalg.norm(d, axis=1), -1, 1))
        around = np.abs(np.arctan2(d[:, 0], d[:, 2])) / np.pi
        return np.clip((1.24 + 0.14 * around**1.5 - down) / 0.12 + 0.6, 0, 1)

    def lod(self, level, budget):
        columns, faces, start = [], [], 0

        def add(t, **c):
            nonlocal start
            used, inverse = np.unique(t, return_inverse=True)
            columns.append({k: v[used] for k, v in c.items()})
            faces.append(inverse.reshape(-1, 3) + start)
            start += len(used)

        for s in self.person.surfaces:
            wanted = budget[s.name]
            if not wanted:
                continue
            n = len(s.positions)
            add(
                simplify(s, wanted), position=s.positions, normal=s.normals, part=np.full(n, PARTS[s.name]),
                weights=s.weights, along=self.along(s) if s.name == "body" else np.zeros(n),
                level=self.level(s.positions) if s.name == "body" else self.under_cap(s.positions),
                uv=pictures.placed(s.uv, s.name), gape=s.moves["AK_25_JawOpen"], purse=s.moves["AK_38_MouthPucker"],
            )  # fmt: skip
        for part, (p, t), bone in self.extras(level):
            t = outward(p, t)
            weights = np.zeros((len(p), len(BONES)))
            weights[:, INDEX[bone]] = 1
            height = (p[:, 1] - p[:, 1].min()) / np.ptp(p[:, 1])
            nothing = np.zeros((len(p), 3))
            add(
                t, position=p, normal=normals_of(p, t), part=np.full(len(p), PARTS[part]), weights=weights,
                along=height, level=np.ones(len(p)), uv=np.zeros((len(p), 2)), gape=nothing, purse=nothing,
            )  # fmt: skip
        return {k: np.concatenate([c[k] for c in columns]) for k in columns[0]}, np.concatenate(faces)

    def extras(self, level):
        if self.caps and CAPS[level]:
            shell, bill = CAPS[level]
            yield "cap", headwear.cap(self.skull, self.size, shell), "head"
            yield "brim", headwear.brim(self.skull, self.size, bill), "head"
        if level == 0:
            yield "shades", headwear.shades(self.eyes, self.size), "head"
        hand = np.linalg.norm(self.joints["middle_01_r"] - self.joints["hand_r"]) / 0.1
        for part, geometry, bone in headwear.hand_props(self.joints, hand, level == 0):
            if part in PROPS[level]:
                yield part, geometry, bone
        if "tray" in PROPS[level]:
            yield "tray", headwear.box(self.joints["spine_03"] + [0, -0.16, 0.42], np.array([0.24, 0.05, 0.16])), "spine_02"


def normals_of(p, t):
    face = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]])
    out = np.zeros_like(p)
    for i in range(3):
        np.add.at(out, t[:, i], face)
    return out / np.maximum(1e-12, np.linalg.norm(out, axis=1))[:, None]


def pack(v):
    byte = lambda x: np.clip(np.round(x * 255), 0, 255).astype(np.uint8)
    move = lambda x: np.pad(np.clip(np.round(x / GAPE * 127), -127, 127), ((0, 0), (0, 1))).astype(np.int8)
    order = np.argsort(-v["weights"], axis=1)[:, :2]
    pair = np.take_along_axis(v["weights"], order, 1)
    position = np.zeros((len(order), 4), np.int16)
    # Half a millimetre, an eighth of a pixel and two degrees are finer than anyone can see.
    position[:, :3] = np.round(v["position"] * UNITS_PER_METRE / 4) * 4
    position[:, 3] = v["part"] + 32 * byte(v["level"]).astype(int)
    normal = np.full((len(order), 4), 127, np.int8)
    normal[:, :3] = np.clip(np.round(v["normal"] * 32) * 4, -127, 127)
    skin = np.stack([order[:, 0], order[:, 1], byte(pair[:, 0] / pair.sum(1)), byte(v["along"])], 1).astype(np.uint8)
    uv = np.minimum(np.round(v["uv"] * 4096) * 16, 65535).astype(np.uint16)
    return dict(position=position, normal=normal, skin=skin, uv=uv, gape=move(v["gape"]), purse=move(v["purse"]))


def packed(rows):
    """Steps from each row to the next, column by column, low bytes before high ones."""
    rows = rows.view(np.uint16 if rows.itemsize == 2 else np.uint8)
    steps = np.diff(rows, axis=0, prepend=np.zeros((1, rows.shape[1]), rows.dtype)).T
    low = (steps & 255).astype(np.uint8).tobytes()
    return low + ((steps >> 8).astype(np.uint8).tobytes() if rows.itemsize == 2 else b"")


def tidy(arrays, triangles):
    """Neighbours next to each other, which draws faster and packs smaller."""
    count = len(arrays["position"])
    order = np.zeros(triangles.size, np.uint32)
    meshoptimizer.optimize_vertex_cache(order, triangles.reshape(-1).astype(np.uint32), vertex_count=count)
    _, first = np.unique(order, return_index=True)
    kept = order[np.sort(first)]
    place = np.zeros(count, np.uint16)
    place[kept] = np.arange(len(kept))
    return {k: np.ascontiguousarray(a[kept]) for k, a in arrays.items()}, place[order].reshape(-1, 3)


class Writer:
    def __init__(self):
        self.blobs, self.size = [], 0

    def add(self, array):
        raw = packed(array)
        at, self.size = self.size, self.size + len(raw)
        self.blobs.append(raw)
        return at


def bake(job):
    """One person: their photographs, their poses and their arrays at each level."""
    folder, spec, budgets = job
    fan = Fan(folder, spec)
    body = next(s for s in fan.person.surfaces if s.name == "body")
    if "print" in spec:
        body.picture = pictures.unbranded(body.picture, spec["print"])
    solver = fan.solver()
    poses = key_poses(solver)
    matrices = [solver.place(pose)[0] for pose in poses.values()]
    levels = []
    for i, budget in enumerate(budgets):
        v, triangles = fan.lod(i, budget)
        arrays, triangles = tidy(pack(v), triangles)
        if i > 1:
            del arrays["gape"], arrays["purse"]
        levels.append((arrays, triangles))
    mask, light = pictures.shirt(body, fan.level(body.positions))
    at = lambda point: [round(float(x), 4) for x in point]
    header = dict(
        name=spec["name"], stature=round(fan.stature, 3), neck=at(fan.joints["neck_01"]),
        crown=at(fan.skull.centre), strands=len(fan.person.surfaces) > 2, cloth=round(light, 4),
    )  # fmt: skip
    print(spec["name"], round(fan.stature, 2), [(len(a["position"]), len(t)) for a, t in levels], round(light, 3), flush=True)
    return header, list(poses), matrices, levels, pictures.pack(fan.person.surfaces, mask)


def write(people, prefix, stem):
    out, bodies = Writer(), []
    for header, _, _, levels, _ in people:
        bodies.append(dict(header, lods=[
            dict(vertices=len(arrays["position"]), triangles=len(triangles), index=out.add(triangles),
                 **{k: out.add(a) for k, a in arrays.items()})
            for arrays, triangles in levels
        ]))  # fmt: skip
    names = people[0][1]
    texture = np.array([m for p in people for m in p[2]]).reshape(len(people) * len(names), -1)
    header = dict(
        version=6, unitsPerMetre=UNITS_PER_METRE, seatHeight=SEAT_HEIGHT, parts=PARTS, gape=GAPE, bones=len(BONES),
        headBones=[INDEX["neck_01"], INDEX["head"]], poses=names, matrices=out.add(texture.astype(np.float16)), bodies=bodies,
    )  # fmt: skip
    text = json.dumps(header, separators=(",", ":")).encode()
    files = [f"{stem}.bin", f"{prefix}faces.webp", f"{prefix}cloth.webp"]
    (OUT / files[0]).write_bytes(b"BLPC" + struct.pack("<I", len(text)) + text + gzip.compress(b"".join(out.blobs), 9, mtime=0))
    Image.fromarray(np.concatenate([p[4][0] for p in people])).save(OUT / files[1], quality=72, method=6)
    Image.fromarray(np.concatenate([p[4][1] for p in people])).save(OUT / files[2], quality=30, method=6)
    for name in files:
        print(name, round((OUT / name).stat().st_size / 1e6, 2), "MB")


def main(folder):
    with Pool() as pool:
        write(pool.map(bake, [(folder, spec, BUDGETS) for spec in CAST], chunksize=1), "", "crowd")
        write(pool.map(bake, [(folder, spec, BUDGETS[:1]) for spec in NEIGHBOURS], chunksize=1), "neighbours-", "neighbours")


if __name__ == "__main__":
    main(pathlib.Path(sys.argv[1]))
