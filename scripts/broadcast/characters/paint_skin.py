"""Skin atlas: tangent normals, and a mask of (shade, flush, hair)."""

import numpy as np
from garments import ramp
from PIL import Image
from raster import bleed, gather, noise, rasterize, to_tangent
from skin import beard_line, hairline, landmarks

HEAD, LIMB = 1024 / 0.68 / 1024, 2200 / 1024  # atlas widths per MakeHuman UV unit
EYE = (0.735, 0.565, 0.125)  # corner and side of the eye tile
STRANDS = (0.44, 0.80, 0.55, 0.19)  # corner and size of the hair strand tile


def layout(part, mark):
    """Places MakeHuman's islands (and new strand coordinates) in the skin atlas."""
    u, v = part.uv.T
    if part.name == "head":
        return np.stack([(v - 0.1455) * HEAD + 0.002, (1.0 - u) * HEAD + 0.002], 1)
    if part.name == "hand":
        return np.stack([(u - 0.568) * LIMB + 0.006, (v - 0.009) * LIMB + 0.555], 1)
    if part.name == "arm":
        low = part.uv.min(0)
        return np.stack([(u - low[0]) * LIMB * 0.9 + 0.44, (v - low[1]) * LIMB * 0.9 + 0.555], 1)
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
        height = np.zeros((size, size), np.float32)
        height[hit] = 0.00005 * pore[hit] + 0.00006 * patchy[hit]
        flush, hairs = 0.10 + 0.05 * broad[hit], np.zeros(len(at))
        shade = 1 + 0.018 * patchy[hit] + 0.025 * broad[hit]
        if name == "head":
            x, y, z = np.abs(at[:, 0]), at[:, 1], at[:, 2]
            eye, mouth = mark["eye"], mark["mouth"]
            lips = sample(athlete, "lips", original)
            blob = lambda c, r: np.exp(-((np.linalg.norm((at * [1, 1, 1] - c) * [1, 1, 0.6], axis=1) / r) ** 2))  # noqa: E731
            sides = lambda cx, cy, cz, r: blob([cx, cy, cz], r) + blob([-cx, cy, cz], r)  # noqa: E731
            flush += 0.24 * sides(0.045, eye[1] - 0.035, 0.10, 0.022) + 0.28 * blob([0, eye[1] - 0.038, 0.15], 0.014)
            flush += 0.40 * sides(0.082, eye[1] - 0.018, 0.012, 0.030)
            flush = np.maximum(flush, 0.92 * lips)
            shade -= 0.12 * sample(athlete, "eyelids", original) + 0.10 * lips
            hairs = brows(eye, x, y, z, pore[hit], patchy[hit])
            scalp = ramp(hairline(mark, at) + 0.0012 * pore[hit], -0.002, 0.007) * np.clip(0.88 + 0.12 * pore[hit], 0, 1)
            hairs = np.maximum(hairs, scalp)
            stubble = ramp(beard_line(mark, at) + 0.0022 * pore[hit] + 0.0015 * patchy[hit], -0.004, 0.011)
            under = ramp(-y, -(mouth[1] - 0.05), -(mouth[1] - 0.09))
            stubble *= (1 - under * 0.7) * np.clip(0.72 + 0.22 * pore[hit], 0, 1) * 0.46
            hairs = np.maximum(hairs, stubble)
            height[hit] += 0.00025 * hairs * pore[hit]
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


def brows(eye, x, y, z, fine, coarse):
    t = np.clip((x - 0.0115) / 0.042, -0.2, 1.2)
    middle = eye[1] + 0.0195 + 0.0065 * np.sin(np.clip(t, 0, 1) * np.pi * 0.62) - 0.0045 * t**3
    half = 0.0046 * (1 - 0.62 * np.clip(t, 0, 1) ** 1.6)
    body = np.clip(1.35 - np.abs(y - middle) / half, 0, 1) * np.clip((t + 0.06) * 9, 0, 1) * np.clip((1.04 - t) * 7, 0, 1)
    return (z > 0.06) * body * np.clip(0.80 + 0.22 * fine + 0.08 * coarse, 0, 1)


def eye_tile(mask, size):
    x0, y0, side = (np.array(EYE) * size).astype(int)
    grid = (np.arange(side) + 0.5) / side * 2 - 1
    x, y = np.meshgrid(grid / 0.92, grid / 0.92)
    r, a = np.hypot(x, y), np.arctan2(y, x)
    iris = np.clip((0.50 - r) / 0.03, 0, 1)
    fibre = 0.72 + 0.16 * np.sin(a * 37 + np.sin(a * 11) * 2) * ramp(r, 0.18, 0.4)
    ring = 1 - 0.62 * ramp(r, 0.40, 0.50)
    white = 0.90 - 0.30 * ramp(r, 0.55, 1.0) - 0.22 * ramp(y, 0.15, 0.7)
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
