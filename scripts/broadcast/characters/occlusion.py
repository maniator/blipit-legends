"""Ambient occlusion per vertex, traced against a dressed figure."""

import numpy as np

RAYS = 24
OUTFIT = ("head", "arm", "hand", "jersey", "pants", "belt", "shoe", "cap")
PAIRED = ("arm", "hand", "sock", "shoe", "shin_guard", "wrist")


def hemisphere():
    i = np.arange(RAYS) + 0.5
    r, a = np.sqrt(i / RAYS), i * np.pi * (3 - np.sqrt(5))
    return np.stack([r * np.cos(a), r * np.sin(a), np.sqrt(1 - r * r)], 1)


def tree(parts):
    from mathutils.bvhtree import BVHTree

    v, f, offset = [], [], 0
    for p in parts:
        for side in (1, -1) if p.name in PAIRED else (1,):
            v.append(p.v * [side, 1, 1])
            f.append((p.f if side > 0 else p.f[:, ::-1]) + offset)
            offset += len(p.v)
    return BVHTree.FromPolygons(np.concatenate(v).tolist(), np.concatenate(f).tolist(), all_triangles=True)


def bake(parts):
    local = hemisphere()
    wearing = {
        "pants_high": ("pants", "pants_high"), "helmet": ("cap", "helmet"), "catcher_helmet": ("cap", "catcher_helmet"),
        "glove": ("hand", "glove"), "mitt": ("hand", "mitt"),
    }  # fmt: skip
    base = tree([parts[n] for n in OUTFIT])
    # The bare arms are thicker than the sleeves that were draped without them.
    armless = tree([parts[n] for n in OUTFIT if n not in ("arm", "hand")])
    for part in parts.values():
        if part.name in ("bat", "eyes", "mask"):
            part.ao = np.ones(len(part.v))
            continue
        bvh = armless if part.name == "jersey" else base
        if part.name not in OUTFIT:
            old, new = wearing.get(part.name, (None, part.name))
            bvh = tree([parts[n] for n in OUTFIT if n != old] + [parts[new]])
        out = np.empty(len(part.v))
        helper = np.where(np.abs(part.n[:, 1:2]) < 0.9, [[0, 1.0, 0]], [[1.0, 0, 0]])
        t = np.cross(helper, part.n)
        t /= np.linalg.norm(t, axis=1, keepdims=True)
        b = np.cross(part.n, t)
        for i, (p, n) in enumerate(zip(part.v + part.n * 0.0025, part.n)):
            rays = local @ np.stack([t[i], b[i], n])
            open_sky = 0.0
            for ray in rays.tolist():
                hit = bvh.ray_cast(p, ray, 0.22)[3]
                open_sky += 1.0 if hit is None else min(hit / 0.22, 1.0) ** 0.7
            out[i] = open_sky / RAYS
        part.ao = out
