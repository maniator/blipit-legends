"""Levels of detail that keep a subset of the original vertices, so weights and shapes stay exact."""

import ctypes

import meshoptimizer as mo
import numpy as np
from meshoptimizer import simplifier
from meshops import edges

# The binding leaves this call's signature undeclared, so floats would not convert.
_f, _u, _z = ctypes.POINTER(ctypes.c_float), ctypes.POINTER(ctypes.c_uint), ctypes.c_size_t
simplifier.lib.meshopt_simplifyWithAttributes.argtypes = [
    _u, _u, _z, _f, _z, _z, _f, _z, _f, _z, ctypes.POINTER(ctypes.c_ubyte), _z, ctypes.c_float, ctypes.c_uint, _f,
]  # fmt: skip
simplifier.lib.meshopt_simplifyWithAttributes.restype = _z

# Near-level triangle budgets; paired parts are counted once.
NEAR = {
    "head": 2600, "eyes": 100, "arm": 420, "hand": 700, "wrist": 90, "hair_short": 420, "hair_full": 480,
    "jersey": 1950, "pants": 1700, "pants_high": 1550, "belt": 300, "sock": 260, "shoe": 900,
    "cap": 560, "helmet": 660, "catcher_helmet": 360, "mask": 1000, "glove": 1520, "mitt": 1700,
    "chest_protector": 800, "shin_guard": 620, "bat": 320,
}  # fmt: skip
LEVELS = {"near": 1.0, "mid": 0.32, "far": 0.085}
# From afar, hard shells fall apart sooner than cloth and get more; the dense scans can spare some.
FIRMER = {"pants": 1.12, "shoe": 0.82, "glove": 0.75, "mitt": 0.75, "helmet": 1.6, "catcher_helmet": 2.4, "cap": 1.4, "eyes": 1.5, "mask": 4.0, "chest_protector": 3.0}
# Coarse cloth can bulge through what is worn over it, so that stands further off at a distance.
STANDOFF = {
    "near": {"chest_protector": 0.006, "shin_guard": 0.005},
    "mid": {"chest_protector": 0.010, "shin_guard": 0.007},
    "far": {"chest_protector": 0.018, "shin_guard": 0.010},
}


# Hats sit on top of a player's outline, where a coarse one looks crumpled, and the sleeves carry the league's mark.
FAR_MORE = {"jersey": 1.6, "cap": 3.4, "helmet": 3.8, "catcher_helmet": 4.5}


def budget(part, level):
    extra = 1 if level == "near" else FIRMER.get(part.name, 1)
    if level == "far":
        extra = FAR_MORE.get(part.name, extra)
    return max(int(NEAR[part.name] * LEVELS[level] * extra), 24)

JOINTS = ("elbow", "knee", "hip", "shoulder")


SLEEVE_ENDS = 8


def kept(part):
    """Points that stay at every level.

    The widest point of the hips on each side, or they come out narrower than the cloth hangs, and a
    ring around the end of each sleeve, or the arm shows through.
    """
    keep = np.zeros(len(part.v), np.uint8)
    if part.name == "jersey":
        # Cloth that is split along a seam still ends only where no other triangle has the same two places.
        _, place = np.unique(part.v.round(5), axis=0, return_inverse=True)
        e, n = edges(place.reshape(-1)[part.f])
        rim = np.isin(place.reshape(-1), e[n == 1]) & (part.v[:, 1] > 1.1)
        for side in (-1, 1):
            end = np.flatnonzero(rim & (part.v[:, 0] * side > 0.25))
            out = part.v[end] - part.v[end].mean(0)
            # Around the arm, which points down and out in the bind pose.
            angle = np.arctan2(out[:, 2], out[:, 0] * side + out[:, 1])
            for k in range(SLEEVE_ENDS):
                off = np.abs(np.angle(np.exp(1j * (angle - 2 * np.pi * k / SLEEVE_ENDS))))
                keep[place.reshape(-1) == place.reshape(-1)[end[off.argmin()]]] = 1
    if part.name.startswith("pants"):
        hips = np.flatnonzero((part.v[:, 1] >= 0.86) & (part.v[:, 1] < 1.0))
        keep[hips[[part.v[hips, 0].argmin(), part.v[hips, 0].argmax()]]] = 1
    return keep


def simplify(part, target, weights, names):
    f = part.f
    if target < NEAR.get(part.name, 0):  # studs are lost at a distance and only waste triangles
        f = f[~np.logical_or.reduce([m for label, m in part.patches if "studs" in label] or [np.zeros(len(f), bool)])]
    f = np.ascontiguousarray(f, np.uint32).ravel()
    if target * 3 >= len(f):
        return f.reshape(-1, 3).astype(int)
    bends = [names.index(f"{j}_{s}") for j in JOINTS for s in "lr"]
    # Texture coordinates count too, or straight cuts across curved seams sample the empty gutter.
    attributes = np.concatenate([part.n, weights[:, bends], part.uv * 2], 1).astype(np.float32)
    # Pants bend most, and hips.ts spreads the bend along the edges left here: too few make a shelf of the hip.
    folds, bend = (0.5, 0.6) if part.name.startswith("pants") else (0.35, 0.25)
    importance = np.array([folds] * 3 + [bend] * len(bends) + [1.0] * 2, np.float32)
    out = np.zeros(len(f), np.uint32)
    count = mo.simplify_with_attributes(
        out, f, part.v.astype(np.float32), np.ascontiguousarray(attributes), importance,
        vertex_lock=kept(part), target_index_count=target * 3, target_error=1.0, options=0,
    )  # fmt: skip
    if count == 0:  # nothing left at this budget; the caller's coarser look is a small remnant
        return simplify(part, target * 2, weights, names)
    return out[:count].reshape(-1, 3).astype(int)


def ordered(f, count):
    """Cache-friendly triangle order and the matching vertex order."""
    index = np.ascontiguousarray(f, np.uint32).ravel()
    best = np.zeros_like(index)
    mo.optimize_vertex_cache(best, index, len(index), count)
    seen, first = np.unique(best, return_index=True)
    keep = seen[np.argsort(first)].astype(int)
    remap = np.zeros(count, int)
    remap[keep] = np.arange(len(keep))
    return keep, remap[best.astype(int)].reshape(-1, 3)
