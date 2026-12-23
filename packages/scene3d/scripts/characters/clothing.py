"""Uniform parts cut from the draped garments and the body suit."""

from pathlib import Path

import numpy as np
from athlete import MORPHS
from garments import BELT, neckline, ramp, sleeve, suit
from meshops import Nearest, clip, even_hems, normals, smooth, subdivide
from part import Part, join, slab


HANG = 0.015
"""Metres: the most room, or nearly, between an arm and its sleeve."""


def garment(work, name):
    d = np.load(Path(work) / f"{name}.npz")
    return even_hems(d["v"], d["f"], 40), d["f"], smooth(d["w"], d["f"], 4), d["m"]


def trim_sleeves(athlete, v, f, w, m, skin):
    """(v, f, w, m) with the sleeves, which hang from the solver like bells, taken in and hemmed straight.

    Cloth keeps its folds, but no part of it stays much farther from the arm than HANG.
    """
    lap, hem = np.abs(v[:, 0]) > 0.2, 0.87
    along = np.where(lap, sleeve(athlete, v), 0)
    a, b = athlete.joints["upperarm_l"], athlete.joints["lowerarm_l"]
    fold = lambda p: np.abs(p[:, :1]) * [1, 0, 0] + p * [0, 1, 1]  # noqa: E731
    limb = [i for i, name in enumerate(athlete.joints) if name.startswith(("upperarm", "lowerarm"))]
    # The arm between points is found on many small faces, so cloth isn't drawn to the corners of large ones.
    fine, faces, bare = subdivide(skin["v"], skin["f"], skin["w"][:, limb].sum(1, keepdims=True), levels=2)
    arm = fold(fine[bare[:, 0] > 0.75])
    on = np.flatnonzero(along > 0.05)
    near = Nearest(arm).blend(fold(v[on]), arm, 3)
    gap = fold(v[on]) - near
    far = np.linalg.norm(gap, axis=1, keepdims=True)
    closer = HANG * (1 - np.exp(-far / HANG))
    # The shirt's side is below the shoulder as well, and stays where it is.
    share = w[on][:, limb].sum(1)
    move = np.zeros_like(v)
    move[on] = gap * (closer / np.maximum(far, 1e-6) - 1) * (ramp(along[on], 0.08, 0.42) * ramp(share, 0.3, 0.7))[:, None]
    side = np.where(v[:, 0] < 0, -1, 1)[:, None] * [1, 0, 0] + [0, 1, 1]
    v = v + smooth(move, f, 5) * side
    # One straight end across the arm, instead of wherever the cloth slid to.
    return clip(v, f, np.where(np.abs(v[:, 0]) > 0.2, hem - sleeve(athlete, v), 1), w, m)


def jersey(athlete, work):
    v, f, w, m = garment(work, "jersey")
    v, f, w, m = trim_sleeves(athlete, v, f, w, m, np.load(Path(work) / "torso.npz"))
    v, f, w, m = clip(v, f, v[:, 1] - (BELT - 0.010), w, m)  # the belt hides the join
    # The shirt billows over the belt without hiding it: what sagged past the top edge is lifted.
    edge, soft = BELT + 0.004, 0.012
    v[:, 1] = edge + soft * np.logaddexp(0, (v[:, 1] - edge) / soft) - soft * np.log(2) * np.exp(-np.abs(v[:, 1] - edge) / soft)
    # The neckband lies on the skin and moves with it, so it neither stands up nor lets skin through.
    skin = np.load(Path(work) / "torso.npz")
    lookup = Nearest(skin["v"])
    near = smooth(1 - ramp(neckline(v), 0.004, 0.045), f, 6)
    close = near > 0.01
    move, follow = np.zeros_like(v), w.copy()
    move[close] = lookup.blend(v[close], skin["v"], 3) + normals(v, f)[close] * 0.0045 - v[close]
    follow[close] = lookup.blend(v[close], skin["w"], 6)
    v = v + smooth(move * near[:, None], f, 4)
    w = w + (smooth(follow, f, 2) - w) * near[:, None]
    part = Part("jersey", v, f, w, m, "jersey")
    armhole = lambda p: np.abs(p[:, 0]) - 0.205 + 0.15 * (p[:, 1] - 1.35)  # noqa: E731
    part.split("sleeve", armhole).split("front", lambda p: p[:, 2] - 0.005)
    return part.split("left", lambda p: p[:, 0], only="+sleeve")


def pants(athlete, work, name):
    v, f, w, m = garment(work, name)
    leg = np.sign(np.load(Path(work) / f"{name}.npz")["rest"][:, 0])
    v, f, w, m, leg = clip(v, f, BELT - 0.008 - v[:, 1], w, m, leg)
    # The solver pinches the cloth where the legs meet. That spot is eased; the folds that run into it stay.
    pinch = ramp(-np.abs(v[:, 0]), -0.055, -0.020) * ramp(v[:, 1], 0.80, 0.85) * ramp(-v[:, 1], -0.95, -0.90)
    for _ in range(10):
        v = v + pinch[:, None] * (smooth(v, f, 1) - v)
    # The thighs leave room between them, more and more on the way down, or a bigger wearer's would grow
    # through each other. At the top they meet in a point, as sewn legs do. Cloth that sagged past the middle
    # goes back to its own leg: left there, it would be stretched into a web between the two.
    gap = 0.020 * np.clip((0.865 - v[:, 1]) / 0.13, 0, 1)
    own = np.where(leg < 0, -1, 1) * v[:, 0]
    apart = (np.maximum(own, 0) ** 4 + gap**4) ** 0.25
    v[:, 0] = np.where(gap > 0, np.where(leg < 0, -apart, apart), v[:, 0])
    part = Part(name, v, f, w, m, "pants")
    knee, hip, foot = (athlete.joints[f"{b}_l"] for b in ("calf", "thigh", "foot"))
    middle = lambda p: np.interp(p[:, 1], [foot[1], knee[1], hip[1]], [foot[2] - 0.01, knee[2] - 0.01, 0.0])  # noqa: E731
    return part.split("left", lambda p: p[:, 0]).split("front", lambda p: p[:, 2] - middle(p))


def over_shoes(part, shoe, room=0.014):
    """Lifts the hems of long pants off the shoes, which came through them at the heels and the laces."""
    side = np.where(part.v[:, 0] < 0, -1.0, 1.0)
    v = part.v * np.stack([side, np.ones(len(side)), np.ones(len(side))], 1)
    _, weld = np.unique(np.round(part.v, 5), axis=0, return_inverse=True)
    weld = weld.reshape(-1)  # patches repeat their seam vertices
    n = smooth(shoe.n, shoe.f, 6) * [1, 0, 1] + np.maximum(smooth(shoe.n, shoe.f, 6), 0) * [0, 1, 0]
    start, low = v.copy(), np.flatnonzero(v[:, 1] < 0.20)
    for _ in range(12):
        gaps = np.linalg.norm(v[low, None] - shoe.v[None], axis=2)
        near = gaps.argmin(1)
        out = n[near] / np.maximum(np.linalg.norm(n[near], axis=1, keepdims=True), 1e-9)
        lack = np.clip(room - np.sum((v[low] - shoe.v[near]) * out, axis=1), 0, None) * (gaps.min(1) < 0.03)
        moved = v - start
        moved[low] += out * lack[:, None]
        whole = np.zeros((weld.max() + 1, 3))
        whole[weld] = moved
        v = start + smooth(whole, weld[part.f], 2)[weld]
    # The heel of the hem hangs just above the ground.
    v[:, 1] = np.where(v[:, 1] < 0.07, 0.07 - (0.07 - v[:, 1]) * 0.043 / max(0.07 - v[:, 1].min(), 0.043), v[:, 1])
    whole = np.zeros((weld.max() + 1, 3))
    whole[weld] = v
    v = np.where(v[:, 1:2] < 0.20, even_hems(whole, weld[part.f], 6)[weld], v)
    part.v = v * np.stack([side, np.ones(len(side)), np.ones(len(side))], 1)
    part.n = welded_normals(part.v, part.f, weld)


def welded_normals(v, f, weld):
    whole = np.zeros((weld.max() + 1, 3))
    whole[weld] = v
    return normals(whole, weld[f])[weld]


def belt(athlete, work):
    v, f, w, m = garment(work, "pants")
    n = normals(v, f)
    v, f, n, w, m = clip(v, f, np.minimum(v[:, 1] - (BELT - 0.031), BELT + 0.009 - v[:, 1]), n, w, m)
    n = smooth(n, f, 30)
    v = smooth(v, f, 6) + n * 0.0105
    band = slab("belt", v, f, w, m, 0.006, "belt", density=0.6)
    band.split("front", lambda p: p[:, 2])
    front = band.v[(np.abs(band.v[:, 0]) < 0.02)][:, 2].max()
    size, at = np.array([0.024, 0.019, 0.004]), np.array([0, BELT - 0.011, front + 0.001])
    buckle = box(at, size)
    near = np.argmin(np.linalg.norm(band.v - at, axis=1))
    plate = Part("buckle", *buckle, np.tile(band.w[near], (len(buckle[0]), 1)), np.tile(band.m[near], (len(buckle[0]), 1, 1)), "metal")
    plate.patches = [("flat", np.ones(len(plate.f), bool))]
    return join("belt", band, plate)


def box(centre, half):
    v, f = [], []
    for axis in range(3):
        for sign in (-1, 1):
            u, w = np.eye(3)[(axis + 1) % 3], np.eye(3)[(axis + 2) % 3]
            corner = [np.eye(3)[axis] * sign + u * a + w * b for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
            k = len(v)
            v += corner
            f += [[k, k + 1, k + 2], [k, k + 2, k + 3]] if sign > 0 else [[k, k + 2, k + 1], [k, k + 3, k + 2]]
    return np.array(v) * half + centre, np.array(f)


def left_leg(athlete, low, high):
    v, f, w, m = subdivide(*suit(athlete))
    return clip(v, f, np.minimum(np.minimum(high - v[:, 1], v[:, 1] - low), v[:, 0]), w, m)


def sock(athlete):
    v, f, w, m = left_leg(athlete, 0.075, 0.50)
    out = 0.004 - 0.005 * ramp(v[:, 1], 0.425, 0.46)[:, None]
    part = Part("sock", v + smooth(normals(v, f), f, 3) * out, f, w, m, "sock", density=0.45)
    ankle, knee = athlete.joints["foot_l"], athlete.joints["calf_l"]
    return part.split("front", lambda p: p[:, 2] - np.interp(p[:, 1], [ankle[1], knee[1]], [ankle[2] - 0.02, knee[2] - 0.02]))


def shoe(athlete):
    top = 0.118
    v, f, w, m = left_leg(athlete, -1, top + 0.01)
    v, f, w, m = subdivide(v, f, w, m)
    ankle = athlete.joints["foot_l"]
    # Low-cut opening that dips at the ankle bone and rises over the tongue and heel.
    tongue = 0.022 * ramp(v[:, 2], ankle[2] + 0.02, ankle[2] + 0.06)
    v, f, w, m = clip(v, f, top - 0.022 + tongue - v[:, 1] + 0.012 * ramp(-v[:, 2], -ankle[2], -ankle[2] + 0.05), w, m)
    n = smooth(normals(v, f), f, 10)
    open_edge = v[:, 1] > 0.07
    v = smooth(v, f, 12, fixed=open_edge) + n * 0.0075
    v[:, 1] = np.maximum(v[:, 1], 0.019)
    toe = ramp(v[:, 2], 0.20, 0.29)
    v[:, 1] += 0.004 * toe
    v = smooth(v, f, 3)
    upper = slab("shoe", v, f, w, m, 0.004, "shoe", density=0.9)
    centre = lambda p: np.interp(p[:, 2], [-0.06, 0.02, 0.15, 0.28], [0.207, 0.208, 0.222, 0.215])  # noqa: E731
    upper.split("outside", lambda p: p[:, 0] - centre(p))
    return join("shoe", upper, sole(athlete, v, w))


def sole(athlete, v, w):
    """Outline of the shoe pressed into a plate, with studs under it."""
    low = v[:, 1] < 0.034
    points = v[low][:, [0, 2]]
    middle = points.mean(0)
    angles = np.linspace(0, 2 * np.pi, 40, endpoint=False)
    directions = np.stack([np.cos(angles), np.sin(angles)], 1)
    ring = []
    for d in directions:
        q = points - middle
        along, off = q @ d, np.abs(q @ [-d[1], d[0]])
        ring.append(middle + d * along[(off < 0.012) & (along > 0)].max())
    ring = np.array(ring)
    ring = (np.roll(ring, 1, 0) + 2 * ring + np.roll(ring, -1, 0)) / 4
    levels = [(0.026, 1.02), (0.012, 1.035), (0.009, 1.0)]
    rows = [np.insert(middle + (ring - middle) * k, 1, y, axis=1) for y, k in levels]
    sv, sf, c = np.concatenate([*rows, [[middle[0], 0.009, middle[1]]]]), [], len(ring)
    for r in range(len(levels) - 1):
        for i in range(c):
            a, b = r * c + i, r * c + (i + 1) % c
            sf += [[a, b, a + c], [b, b + c, a + c]]
    base = (len(levels) - 1) * c
    sf += [[base + i, base + (i + 1) % c, len(levels) * c] for i in range(c)]
    pieces = [(sv, np.array(sf))]
    spots = [(0.8, a) for a in (0.35, 1.1, 1.57, 2.05, 2.8)] + [(0.45, 0.4), (0.45, 2.7), (0.72, -1.2), (0.72, -1.95), (0.5, -0.9), (0.5, -2.2)]
    for k, angle in spots:
        i = int(round((angle % (2 * np.pi)) / (2 * np.pi) * c)) % c
        at = middle + (ring[i] - middle) * k
        pieces.append(box(np.array([at[0], 0.005, at[1]]), np.array([0.006, 0.005, 0.0035])))
    offset, vs, fs = 0, [], []
    for pv, pf in pieces:
        vs.append(pv), fs.append(pf + offset)
        offset += len(pv)
    sv, sf = np.concatenate(vs), np.concatenate(fs)
    names = list(athlete.joints)
    sw = np.zeros((len(sv), len(names)))
    front = ramp(sv[:, 2], athlete.joints["ball_l"][2] - 0.03, athlete.joints["ball_l"][2] + 0.03)
    sw[:, names.index("ball_l")], sw[:, names.index("foot_l")] = front, 1 - front
    part = Part("sole", sv, sf, sw, np.zeros((len(sv), len(MORPHS), 3)), "sole")
    studs = np.arange(len(sf)) >= len(pieces[0][1])
    part.patches = [("flat", ~studs), ("studsflat", studs)]
    return part
