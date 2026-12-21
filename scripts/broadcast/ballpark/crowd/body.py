"""Builds one spectator: skin for head and hands only, a clothing shell for everything else.

The clothing shell is MakeHuman's `helper-tights` suit, relaxed and padded so it drapes like
cloth. No unclothed torso or leg geometry is ever assembled, so none can ship.
"""

from dataclasses import dataclass

import numpy as np

import headwear
import mouth
from skeleton import INDEX, joints_of, weights_of

PARTS = ["suit", "skin", "hand", "eye", "hair_a", "hair_b", "hair_c", "cap", "brim", "shades",
         "cup", "phone", "snack", "finger", "tray", "teeth"]  # fmt: skip
PART = {name: i for i, name in enumerate(PARTS)}


@dataclass
class Piece:
    """Triangles of one part.

    `along` runs 0–1 down a limb (or marks where a beard grows), `tint` darkens creases, and
    `level` is a height every body shares: 0.1 ankle, 0.5 shirt hem, 1 collar. On skin and teeth
    it is how far a point follows the jaw. `face` holds the mouth's centre and size, on faces only.
    """

    part: str
    positions: np.ndarray
    triangles: np.ndarray
    weights: np.ndarray
    along: np.ndarray
    tint: np.ndarray
    level: np.ndarray | None = None
    face: tuple | None = None


def triangles_of(quads):
    q = np.array(quads)
    return np.vstack([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])


def compact(positions, triangles, *extra):
    used, inverse = np.unique(triangles, return_inverse=True)
    return (positions[used], inverse.reshape(-1, 3), *(e[used] for e in extra))


def normals_of(positions, triangles):
    a, b, c = (positions[triangles[:, i]] for i in range(3))
    face = np.cross(b - a, c - a)
    out = np.zeros_like(positions)
    for i in range(3):
        np.add.at(out, triangles[:, i], face)
    return out / np.maximum(1e-12, np.linalg.norm(out, axis=1))[:, None]


def relax(positions, triangles, strength, rounds):
    """Laplacian smoothing with a per-vertex strength."""
    edges = np.vstack([triangles[:, [0, 1]], triangles[:, [1, 2]], triangles[:, [2, 0]]])
    edges = np.unique(np.sort(edges, axis=1), axis=0)
    count = np.zeros(len(positions))
    np.add.at(count, edges.ravel(), 1)
    for _ in range(rounds):
        total = np.zeros_like(positions)
        np.add.at(total, edges[:, 0], positions[edges[:, 1]])
        np.add.at(total, edges[:, 1], positions[edges[:, 0]])
        positions = positions + strength[:, None] * (total / count[:, None] - positions)
    return positions


def _along(points, joints, side, chain):
    """Fraction of the way down a limb, measured along its bones."""
    pts = [joints[b + side] for b in chain]
    lengths = [np.linalg.norm(b - a) for a, b in zip(pts, pts[1:])]
    total, start = sum(lengths), 0.0
    best, out = np.full(len(points), 1e9), np.zeros(len(points))
    for a, b, length in zip(pts, pts[1:], lengths):
        t = np.clip((points - a) @ (b - a) / length**2, 0, 1)
        gap = np.linalg.norm(points - (a + t[:, None] * (b - a)), axis=1)
        closer = gap < best
        best = np.where(closer, gap, best)
        out = np.where(closer, (start + t * length) / total, out)
        start += length
    return out


def build(library, spec):
    """Pieces of a spectator for each level of detail, plus rest joints, mouth, left eye and lips."""
    shape = library.shape(**spec["shape"])
    scale = spec["stature"] / np.ptp(shape[np.unique(library.faces["body"]), 1])
    shape = shape * scale
    joints = joints_of(library, shape)
    weights = weights_of(library, len(shape))
    suit = _suit(library, shape, joints, weights)
    skin = _skin(library, shape, joints, weights)
    levels = []
    for level in range(4):
        body = [suit, *skin[: 3 if level else 4]] if level < 2 else [_close(suit, joints)]
        levels.append(body + headwear.pieces(library, shape, joints, spec, level))
    joint = shape[np.unique(library.faces["joint-mouth"])].mean(0)
    eye = shape[np.unique(library.faces["helper-l-eye"])].mean(0)
    return levels, joints, joint, eye, mouth.meeting(shape)


def _close(piece, joints):
    """Cap the collar and turn the cuffs into mittens, so distant versions can be reduced further.

    Growing the hands out of the sleeves leaves nothing that could come apart from the arm.
    """
    edges = np.vstack([piece.triangles[:, [0, 1]], piece.triangles[:, [1, 2]], piece.triangles[:, [2, 0]]])
    pairs = {tuple(e) for e in edges}
    follow = {b: a for a, b in pairs if (b, a) not in pairs}
    p, t = [piece.positions], [piece.triangles]
    extra = {k: [getattr(piece, k)] for k in ("weights", "along", "tint", "level")}
    count = len(piece.positions)

    def add(points, loop, **given):
        nonlocal count
        p.append(points)
        for k, v in extra.items():
            own = getattr(piece, k)[loop]
            v.append(given.get(k, own if len(points) > 1 else own.mean(0, keepdims=True)))
        count += len(points)
        return np.arange(count - len(points), count)

    while follow:
        start = at = next(iter(follow))
        loop = []
        while at in follow:
            loop.append(at)
            at = follow.pop(at)
        if at != start:
            continue
        ring, last = piece.positions[loop], np.array(loop)
        middle = ring.mean(0, keepdims=True)
        side = "_l" if middle[0, 0] > 0 else "_r"
        if np.linalg.norm(middle - joints["hand" + side]) < 0.09:
            on_hand = np.zeros((len(loop), len(INDEX)))
            on_hand[:, INDEX["hand" + side]] = 1
            knuckles = joints["middle_01" + side]
            to = knuckles - joints["hand" + side]
            wide = knuckles + to * 0.25 + (ring - middle) * 1.25
            skin = dict(weights=on_hand, along=np.ones(len(loop)))
            outer = add(wide, loop, **skin)
            t.append(np.stack([last, np.roll(last, -1), outer], 1))
            t.append(np.stack([np.roll(last, -1), np.roll(outer, -1), outer], 1))
            last, middle = outer, (knuckles + to * 0.95)[None]
            tip = add(middle, loop, weights=on_hand[:1], along=np.ones(1))[0]
        else:
            tip = add(middle, loop)[0]
        t.append(np.stack([last, np.roll(last, -1), np.full(len(last), tip)], 1))
    joined = {k: np.concatenate(v) for k, v in extra.items()}
    return Piece("suit", np.concatenate(p), np.concatenate(t), **joined)


def _suit(library, shape, joints, weights):
    faces = triangles_of(library.faces["helper-tights"])
    collar = joints["neck_01"][1] + 0.028 * np.ptp(shape[:, 1]) / 1.8
    faces = faces[(shape[faces][:, :, 1] < collar).any(1)]
    shape = shape.copy()
    neck = weights[:, INDEX["neck_01"]] + weights[:, INDEX["head"]] > 0.3
    shape[neck, 1] = np.minimum(shape[neck, 1], collar)
    p, t, w = compact(shape, faces, weights)
    w = w / np.maximum(1e-9, w.sum(1))[:, None]
    limb = np.zeros(len(p))
    along = np.zeros(len(p))
    for side in ("l", "r"):
        arm = w[:, [INDEX[b + side] for b in ("upperarm_", "lowerarm_", "hand_")]].sum(1) > 0.5
        leg = w[:, [INDEX[b + side] for b in ("thigh_", "calf_", "foot_")]].sum(1) > 0.5
        along[arm] = _along(p[arm], joints, "_" + side, ["upperarm", "lowerarm", "hand"])
        along[leg] = _along(p[leg], joints, "_" + side, ["thigh", "calf", "foot"])
        limb[arm], limb[leg] = 1, 2
    foot = w[:, INDEX["foot_l"]] + w[:, INDEX["foot_r"]]
    size = np.ptp(p[:, 1]) / 1.7
    # The sleeve closes onto the wrist, so the hand grows out of it without a step.
    wrist = np.where(limb == 1, mouth.smoothstep(0.72, 0.97, along), 0)
    strength = np.where(limb == 0, 0.55, 0.4) * (1 - 0.8 * foot) * (1 - wrist)
    p = relax(p, t, strength, 7)
    pad = np.select([limb == 1, limb == 2], [0.009 - 0.0075 * wrist, 0.013], 0.012) * size
    p = p + normals_of(p, t) * (pad * (1 - foot) + 0.006 * foot)[:, None]
    _shape_shoes(p, w, joints)
    marks = [p[:, 1].min(), joints["foot_l"][1], joints["pelvis"][1] - 0.03 * size, collar]
    level = np.interp(p[:, 1], marks, [0, 0.1, 0.5, 1])
    under = np.exp(-(((level - 0.47) / 0.03) ** 2)) * 0.25  # shade where the shirt overhangs
    return Piece("suit", p, t, w, along, 1 - under, level)


def _shape_shoes(p, weights, joints):
    """Turns the suit's feet into shoes, in place: flat sole, rounded toes."""
    for side in ("l", "r"):
        ankle, ball = joints["foot_" + side], joints["ball_" + side]
        near = weights[:, INDEX["foot_" + side]] > 0.5
        floor = p[near, 1].min()
        low = near & (p[:, 1] < floor + 0.35 * (ankle[1] - floor))
        p[low, 1] = floor + (p[low, 1] - floor) * 0.3
        toes = near & (p[:, 2] > ball[2])
        middle = p[toes].mean(0)
        p[toes, 1] = np.maximum(p[toes, 1], floor)
        p[toes, 1] += np.clip(floor + 0.05 - p[toes, 1], 0, 0.012)
        p[toes, 0] = middle[0] + (p[toes, 0] - middle[0]) * 0.94


def _skin(library, shape, joints, weights):
    faces = triangles_of(library.faces["body"])
    out = []
    head = weights[:, INDEX["head"]] + weights[:, INDEX["neck_01"]]
    keep = (head[faces] > 0.45).all(1)
    keep &= shape[faces][:, :, 1].min(1) > joints["neck_01"][1] - 0.035
    inside = shape[faces].mean(1)
    keep &= ~_inside_mouth(inside, shape[np.unique(library.faces["joint-mouth"])].mean(0))
    p, t, w = compact(shape, faces[keep], weights)
    ids, size, lips = np.unique(faces[keep]), mouth.size_of(library, shape), mouth.meeting(shape)
    jaw = mouth.jaw_weights(p, t, *np.searchsorted(ids, [mouth.UPPER, mouth.LOWER]), lips, size)
    shade = _face_shade(p, library, shape)
    shade[mouth.lining(p, normals_of(p, t), lips, size)] = 0.06
    beard = _beard(p, _lips(library, shape), joints)
    out.append(Piece("skin", p, t, _rigid(w), beard, shade, jaw, (lips, size)))
    for side in ("l", "r"):
        hand = weights[:, INDEX["hand_" + side]]
        # Reach well up into the sleeve: the two overlap however the wrist bends.
        elbow, wrist = joints["lowerarm_" + side], joints["hand_" + side]
        down = (shape - elbow) @ (wrist - elbow) / ((wrist - elbow) ** 2).sum()
        near = np.linalg.norm(shape - wrist, axis=1) < 0.09
        chosen = ((hand > 0.35) | (near & (down > 0.82)))[faces].any(1)
        p, t, w = compact(shape, faces[chosen], weights)
        out.append(Piece("hand", p, t, _rigid(w), np.zeros(len(p)), np.ones(len(p))))
    p, t, jaw, shade = mouth.interior(library, shape, size)
    out.append(Piece("teeth", p, t, headwear.bound(len(p), "head"), np.zeros(len(p)), shade, jaw))
    return out


def _rigid(w):
    return w / np.maximum(1e-9, w.sum(1))[:, None]


def _inside_mouth(c, mouth):
    d = c - mouth
    return (np.abs(d[:, 0]) < 0.03) & (np.abs(d[:, 1]) < 0.022) & (d[:, 2] < 0.012) & (d[:, 2] > -0.07)


def _lips(library, shape):
    """Height at which the lips meet, at the depth of the teeth. The mouth joint is well above it."""
    teeth = np.mean([shape[np.unique(library.faces[f"helper-{k}-teeth"])].mean(0) for k in ("upper", "lower")], 0)
    return np.array([0, mouth.meeting(shape)[1], teeth[2]])


def _beard(p, lips_at, joints):
    """1 where a beard grows: jaw, chin and upper lip."""
    d = p - lips_at
    front = np.clip((d[:, 2] + 0.075) / 0.03, 0, 1)
    below = np.clip((0.022 - d[:, 1] - np.abs(d[:, 0]) * -0.35) / 0.012, 0, 1)
    throat = np.clip((d[:, 1] + 0.075) / 0.02, 0, 1)
    lips = np.clip(np.hypot(d[:, 0] / 0.026, d[:, 1] / 0.010) - 0.8, 0, 1) * 1.0
    lips = np.where(d[:, 2] < 0.0, 1, lips)
    return front * below * throat * np.clip(lips, 0, 1)


def _face_shade(p, library, shape):
    """Soft darkening around the eyes and lips so faces read at a distance."""
    shade = np.ones(len(p))
    for side in ("l", "r"):
        eye = shape[np.unique(library.faces[f"helper-{side}-eye"])].mean(0)
        d = (p - eye) / np.array([0.024, 0.012, 0.03])
        shade -= 0.45 * np.exp(-((d**2).sum(1)))
        brow = eye + np.array([0.003 * (1 if side == "l" else -1), 0.021, 0.02])
        d = (p - brow) / np.array([0.02, 0.0045, 0.03])
        shade -= 0.55 * np.exp(-((d**2).sum(1)))
    d = (p - _lips(library, shape)) / np.array([0.022, 0.006, 0.04])
    shade -= 0.3 * np.exp(-((d**2).sum(1)))
    return np.clip(shade, 0.2, 1)
