"""Skin atlas: tangent normals, and a mask of (shade, flush, hair)."""

import numpy as np
from garments import ramp
from PIL import Image
from meshops import hollows
from raster import bleed, gather, noise, rasterize, to_tangent
from skin import beard_line, hairline, landmarks

HEAD, LIMB = 1024 / 0.68 / 1024, 2200 / 1024  # atlas widths per MakeHuman UV unit
ARM = (0.6105, 0.7555)  # MakeHuman's corner of the forearm island
EYE = (0.735, 0.565, 0.125)  # corner and side of the eye tile
STRANDS = (0.44, 0.80, 0.55, 0.19)  # corner and size of the hair strand tile


def layout(part, mark):
    """Places MakeHuman's islands (and new strand coordinates) in the skin atlas."""
    u, v = part.uv.T
    if part.name == "head":
        out = np.stack([(v - 0.1455) * HEAD + 0.002, (1.0 - u) * HEAD + 0.002], 1)
        # The neck belongs to the torso island, and lids and inner lips have small ones of their own.
        neck, lips, lids = (u < 0.6) & (v > 0.70), v < 0.10, (u < 0.2) & (v < 0.70)
        out[neck] = np.stack([(u - 0.235) * 1.45 + 0.004, (v - 0.775) * 0.60 + 0.426], 1)[neck]
        out[lips] = np.stack([(u - 0.76) * 0.7 + 0.44, (v - 0.01) * 1.0 + 0.426], 1)[lips]
        out[lids] = np.stack([(u - 0.01) * 0.7 + 0.58, (v - 0.545) * 0.7 + 0.426], 1)[lids]
        return out
    if part.name in ("arm", "hand", "wrist"):
        hand = np.stack([(u - 0.568) * LIMB + 0.006, (v - 0.009) * LIMB + 0.555], 1)
        arm = np.stack([(u - ARM[0]) * LIMB * 0.9 + 0.44, (v - ARM[1]) * LIMB * 0.9 + 0.555], 1)
        return np.where(part.uv[:, 1:] > 0.5, arm, hand)  # a strip of the forearm runs onto the hand
    if part.name == "eyes":
        x, y, side = EYE
        return part.uv * side * 0.46 + [x + side / 2, y + side / 2]
    x, y, w, h = STRANDS
    around = np.abs(np.arctan2(part.v[:, 0], part.v[:, 2] - 0.02)) / np.pi  # mirrored, so no seam at the back
    up = (part.v[:, 1] - mark["mouth"][1] + 0.10) / 0.26
    return np.stack([x + w * (0.01 + 0.98 * around), y + h * np.clip(up, 0, 1)], 1)


def sample(athlete, name, uv):
    image = np.asarray(Image.open(athlete.mh.root / "textures" / f"mpfb_{name}.jpg"), np.float32) / 255
    size = image.shape[0]
    x, y = (np.clip(uv[:, 0], 0, 1) * (size - 1)).astype(int), ((1 - np.clip(uv[:, 1], 0, 1)) * (size - 1)).astype(int)
    return image[y, x]


def paint(athlete, parts, sources, near, size):
    mark = landmarks(athlete)
    normal = np.zeros((size, size, 3), np.float32)
    normal[..., 2] = 1
    mask = np.zeros((size, size, 3), np.float32) + [1, 0, 0]
    filled = np.zeros((size, size), bool)
    pore, patchy, broad = (noise(size, r, 20 + r) for r in (1, 4, 14))
    for name in ("head", "arm", "hand"):
        part = parts[name]
        owner, bary = rasterize(part.uv, part.f, size)
        hit = owner >= 0
        low, low_bary = rasterize(part.uv, near[name], size)
        low[~hit] = -1
        p, n = (gather(owner, bary, part.f, a) for a in (part.v, part.n))
        original = gather(owner, bary, part.f, sources[name])[hit]
        at = p[hit]
        # Texture coordinates stretch down the neck, and noise would streak there.
        calm = ramp(at[:, 1], mark["mouth"][1] - 0.085, mark["mouth"][1] - 0.045) * 0.8 + 0.2 if name == "head" else 1.0
        height = np.zeros((size, size), np.float32)
        height[hit] = (0.00004 * pore[hit] + 0.00006 * patchy[hit]) * calm
        flush, hairs = 0.13 + (0.075 * broad[hit] + 0.045 * patchy[hit]) * calm, np.zeros(len(at))
        shade = 1 + (0.028 * patchy[hit] + 0.040 * broad[hit] + 0.012 * pore[hit]) * calm
        if name == "head":
            x, y, z = np.abs(at[:, 0]), at[:, 1], at[:, 2]
            eye, mouth = mark["eye"], mark["mouth"]
            lips = sample(athlete, "lips", original)
            blob = lambda c, r: np.exp(-((np.linalg.norm((at * [1, 1, 1] - c) * [1, 1, 0.6], axis=1) / r) ** 2))  # noqa: E731
            sides = lambda cx, cy, cz, r: blob([cx, cy, cz], r) + blob([-cx, cy, cz], r)  # noqa: E731
            lines = features(mark, at)
            height[hit] -= lines
            shade -= np.clip(lines / 0.0011, 0, 1) * 0.16
            dent = sum(hollows(part.v, part.f, part.n, steps) / depth for steps, depth in ((3, 0.0009), (12, 0.0035)))
            dent = gather(owner, bary, part.f, dent[:, None])[hit][:, 0]
            shade *= 1 - 0.13 * np.clip(dent, -0.5, 1.8)
            flush += 0.10 * np.clip(dent, 0, 1.5)
            flush += 0.24 * sides(0.045, eye[1] - 0.035, 0.10, 0.022) + 0.28 * blob([0, eye[1] - 0.038, 0.15], 0.014)
            flush += 0.40 * sides(0.082, eye[1] - 0.018, 0.012, 0.030)
            flush = np.maximum(flush, 0.66 * lips * (1 + 0.10 * patchy[hit]))
            shade -= 0.12 * sample(athlete, "eyelids", original) + 0.10 * lips
            shade *= 1 - 0.80 * np.clip(sample(athlete, "inside-mouth", original) * 1.5, 0, 1)
            parting = np.exp(-(((y - mouth[1] - 0.0005) / 0.0024) ** 2)) * np.clip((0.027 - x) / 0.004, 0, 1) * (z > 0.10)
            shade *= 1 - 0.60 * parting
            flush = np.maximum(flush, 0.7 * parting)
            lid = lid_edge(athlete, at)
            shade -= 0.22 * np.exp(-(((y - eye[1] + 0.013) / 0.006) ** 2)) * np.exp(-(((x - 0.030) / 0.014) ** 2)) * (z > 0.07)
            hairs = np.maximum(brows(eye, x, y, z, pore[hit]), lid)
            scalp = ramp(hairline(mark, at), 0.000, 0.008) * np.clip(0.88 + 0.12 * pore[hit], 0, 1)
            # Stubbly fade below the hair at the back of the neck.
            fade = ramp(hairline(mark, at) + 0.003 * pore[hit], -0.014, 0.006) * (z < 0.02) * 0.80
            hairs = np.maximum.reduce([hairs, scalp, fade * np.clip(0.80 + 0.25 * pore[hit], 0, 1)])
            stubble = ramp(beard_line(mark, at) + 0.0022 * pore[hit] + 0.0015 * patchy[hit], -0.004, 0.011)
            under = ramp(-y, -(mouth[1] - 0.05), -(mouth[1] - 0.09))
            stubble *= (1 - under * 0.7) * np.clip(0.72 + 0.22 * pore[hit], 0, 1) * 0.46
            hairs = np.maximum(hairs, stubble)
            height[hit] += 0.00014 * hairs * pore[hit]
        elif name == "hand":
            flush += 0.22 * sample(athlete, "fingernails", original)
            shade += 0.06 * sample(athlete, "fingernails", original)
        ao = gather(owner, bary, part.f, part.ao[:, None])[hit][:, 0]
        mask[hit] = np.stack([np.clip(0.42 + 0.60 * ao, 0, 1) * shade * 0.94, flush, hairs], 1)
        smooth = gather(low, low_bary, near[name], part.n)
        tangent = to_tangent(n, part.v, smooth, part.uv, near[name], low, height)
        normal[low >= 0] = tangent[low >= 0]
        filled |= hit
    normal, mask = bleed(normal, filled), bleed(mask, filled)
    eye_tile(mask, size)
    strand_tile(normal, mask, size)
    return normal, np.clip(mask, 0, 1)


def groove(p, points, width, depth):
    """Depth of a soft crease that follows a polyline, tapered at both ends."""
    points = np.asarray(points, float)
    best, share = np.full(len(p), 9.0), np.zeros(len(p))
    for i, (a, b) in enumerate(zip(points[:-1], points[1:])):
        t = np.clip((p - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)
        far = np.linalg.norm(p - a - t[:, None] * (b - a), axis=1)
        closer = far < best
        best[closer], share[closer] = far[closer], ((i + t) / (len(points) - 1))[closer]
    return depth * np.exp(-((best / width) ** 2)) * np.sin(np.pi * np.clip(share, 0.04, 0.96)) ** 0.6


def features(mark, at):
    """Lines a grown man's face has and the base mesh does not. Coordinates are (|x|, y)."""
    ex, ey, my = mark["eye"][0], mark["eye"][1], mark["mouth"][1]
    front = at[:, 2] > 0.075
    p = np.stack([np.abs(at[:, 0]), at[:, 1]], 1)
    out = groove(p, [(0.017, ey - 0.040), (0.024, ey - 0.050), (0.029, my + 0.012), (0.032, my - 0.004)], 0.0030, 0.0011)
    out += groove(p, [(ex - 0.014, ey - 0.011), (ex - 0.004, ey - 0.0175), (ex + 0.010, ey - 0.016)], 0.0022, 0.0006)
    for rise in (-0.004, 0.0, 0.005):  # the corners of the eyes
        out += groove(p, [(ex + 0.0185, ey - 0.001 + rise * 0.4), (ex + 0.029, ey - 0.002 + rise * 1.8)], 0.0011, 0.00035)
    for lift in (0.036, 0.046):  # forehead
        out += groove(p, [(-0.01, ey + lift), (0.018, ey + lift + 0.002), (0.040, ey + lift - 0.001)], 0.0018, 0.00035)
    out += groove(p, [(0.0065, ey + 0.012), (0.0075, ey + 0.026)], 0.0016, 0.00045)
    out += groove(p, [(0.0, my - 0.019), (0.012, my - 0.0185), (0.020, my - 0.015)], 0.0030, 0.0007)
    return out * front


def lid_edge(athlete, at):
    """Lashes: a dark rim where the lids meet the eyeball, heavier above."""
    eyes = np.unique(np.concatenate([np.ravel(f) for f in athlete.group("helper-l-eye")]))
    ball = athlete.vertices[eyes]
    centre = (ball.min(0) + ball.max(0)) / 2
    radius = np.linalg.norm(ball - centre, axis=1).max()
    q = at * [1, 1, 1]
    q[:, 0] = np.abs(q[:, 0])
    q = q - centre
    gap = np.linalg.norm(q, axis=1) - radius
    upper = np.clip(q[:, 1] / 0.003 + 0.6, 0.25, 1)
    return np.clip(1.5 - np.abs(gap) / 0.0011, 0, 1) * upper * (q[:, 2] > 0.002)


def strokes(along, across):
    """Hair-like streaks from stretched noise; inputs in metres."""
    grain = noise(512, 0, 77)
    u, w = along / 0.0050 * 4, across / 0.00042
    i, j = np.floor(u).astype(int), np.floor(w).astype(int)
    a, b = u - i, w - j
    take = lambda y, x: grain[y % 512, x % 512]  # noqa: E731
    return (take(j, i) * (1 - a) + take(j, i + 1) * a) * (1 - b) + (take(j + 1, i) * (1 - a) + take(j + 1, i + 1) * a) * b


def brows(eye, x, y, z, fine):
    t = np.clip((x - 0.0115) / 0.042, -0.2, 1.2)
    middle = eye[1] + 0.0195 + 0.0065 * np.sin(np.clip(t, 0, 1) * np.pi * 0.62) - 0.0045 * t**3
    half = 0.0050 * (1 - 0.60 * np.clip(t, 0, 1) ** 1.6)
    body = np.clip(1.35 - np.abs(y - middle) / half, 0, 1) * np.clip((t + 0.06) * 9, 0, 1) * np.clip((1.04 - t) * 7, 0, 1)
    lean = 1.15 * (1 - np.clip(t, 0, 1)) + 0.12  # hairs stand up at the nose and lie flat outside
    streak = strokes(x * np.cos(lean) + y * np.sin(lean), y * np.cos(lean) - x * np.sin(lean))
    return (z > 0.06) * np.clip(body * (0.66 + 0.26 * streak + 0.05 * fine), 0, 1)


def eye_tile(mask, size):
    x0, y0, side = (np.array(EYE) * size).astype(int)
    grid = (np.arange(side) + 0.5) / side * 2 - 1
    x, y = np.meshgrid(grid / 0.92, grid / 0.92)
    r, a = np.hypot(x, y), np.arctan2(y, x)
    iris = np.clip((0.50 - r) / 0.03, 0, 1)
    fibre = 0.72 + 0.16 * np.sin(a * 37 + np.sin(a * 11) * 2) * ramp(r, 0.18, 0.4)
    ring = 1 - 0.62 * ramp(r, 0.40, 0.50)
    white = 0.74 - 0.26 * ramp(r, 0.55, 1.0) - 0.22 * ramp(y, 0.15, 0.7)
    shade = white * (1 - iris) + fibre * ring * iris
    shade *= 1 - 0.97 * np.clip((0.20 - r) / 0.03, 0, 1)
    glint = np.clip((0.075 - np.hypot(x + 0.16, y - 0.20)) / 0.03, 0, 1)
    shade = shade * (1 - glint) + glint
    mask[y0 : y0 + side, x0 : x0 + side] = np.stack([shade, iris * (1 - glint), 0 * r], -1)


def strand_tile(normal, mask, size):
    x, y, w, h = (int(round(k * size)) for k in STRANDS)
    rng = np.random.default_rng(5)
    rows, columns = np.mgrid[0:h, 0:w]
    bend = 3.5 * np.sin(rows / 23.0 + columns / 31.0) + 2 * np.sin(rows / 9.0 - columns / 17.0)
    lock = np.interp((columns + bend) % w, np.arange(w), np.convolve(np.tile(rng.standard_normal(w), 3), [0.25, 0.5, 0.25], "same")[w : 2 * w])
    clump = np.sin((columns + bend * 2) / 6.5)
    height = lock + 0.8 * clump
    gx = np.gradient(height, axis=1)
    n = np.stack([-gx * 0.55, 0 * gx, np.ones_like(gx)], -1)
    normal[y : y + h, x : x + w] = n / np.linalg.norm(n, axis=-1, keepdims=True)
    mask[y : y + h, x : x + w] = np.stack([np.clip(0.74 + 0.10 * height, 0.35, 1), 0 * gx, 0 * gx], -1)
