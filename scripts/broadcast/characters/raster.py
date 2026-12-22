"""Triangle rasterizer in texture space, with gutters so mipmaps never bleed."""

import numpy as np


def rasterize(uv, f, size):
    """Per texel: triangle index (-1 when empty) and barycentric coordinates."""
    height = width = size
    owner = np.full((height, width), -1, np.int32)
    bary = np.zeros((height, width, 3), np.float32)
    p = uv * size - 0.5
    for t, (a, b, c) in enumerate(p[f]):
        x0, y0 = np.maximum(np.ceil(np.minimum(np.minimum(a, b), c) - 0.01).astype(int), 0)
        x1, y1 = np.minimum(np.floor(np.maximum(np.maximum(a, b), c) + 0.01).astype(int), size - 1)
        det = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        if x1 < x0 or y1 < y0 or abs(det) < 1e-12:
            continue
        x, y = np.arange(x0, x1 + 1) - a[0], (np.arange(y0, y1 + 1) - a[1])[:, None]
        v = (x * (c[1] - a[1]) - y * (c[0] - a[0])) / det
        w = ((b[0] - a[0]) * y - (b[1] - a[1]) * x) / det
        u = 1 - v - w
        inside = (u > -1e-3) & (v > -1e-3) & (w > -1e-3)
        if inside.any():
            owner[y0 : y1 + 1, x0 : x1 + 1][inside] = t
            bary[y0 : y1 + 1, x0 : x1 + 1][inside] = np.stack([u, v, w], -1)[inside]
    return owner, bary


def gather(owner, bary, f, values):
    out = np.zeros((*owner.shape, *values.shape[1:]), np.float32)
    hit = owner >= 0
    corners = values[f[owner[hit]]]
    out[hit] = np.einsum("nk,nk...->n...", bary[hit], corners)
    return out


def bleed(image, filled, steps=16):
    """Grows chart colors outwards into the gutters."""
    image, filled = image.copy(), filled.copy()
    for _ in range(steps):
        total, count = np.zeros_like(image), np.zeros(filled.shape, np.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            near = np.roll(filled, (dy, dx), (0, 1))
            total += np.roll(image, (dy, dx), (0, 1)) * near[..., None]
            count += near
        grow = ~filled & (count > 0)
        image[grow] = total[grow] / count[grow][:, None]
        filled |= grow
    return image


def blur(field, radius):
    """Separable box blur applied three times; close enough to a Gaussian."""
    out = field.astype(np.float32)
    k = 2 * radius + 1
    for _ in range(3):
        for axis in (0, 1):
            pad = [(0, 0)] * out.ndim
            pad[axis] = (radius + 1, radius)
            total = np.cumsum(np.pad(out, pad, mode="wrap"), axis=axis, dtype=np.float64)
            n = field.shape[axis]
            take = lambda s: np.take(total, np.arange(s, s + n), axis=axis)  # noqa: E731
            out = ((take(k) - take(0)) / k).astype(np.float32)
    return out


def noise(size, radius, seed):
    grain = blur(np.random.default_rng(seed).standard_normal((size, size)), radius)
    return grain / grain.std()


def to_tangent(world, position, normal, uv, f, owner, extra=None):
    """Expresses a world normal the way three.js rebuilds it from screen derivatives.

    `extra` is a height map in metres whose slope is added on top.
    """
    hit = owner >= 0
    tri = f[owner[hit]]
    e1, e2 = position[tri[:, 1]] - position[tri[:, 0]], position[tri[:, 2]] - position[tri[:, 0]]
    d1, d2 = uv[tri[:, 1]] - uv[tri[:, 0]], uv[tri[:, 2]] - uv[tri[:, 0]]
    n = normal[hit]
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    det = d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]
    det = np.where(np.abs(det) < 1e-14, 1e-14, det)[:, None]
    # Surface directions along which u and v grow.
    t = (e1 * d2[:, 1:] - e2 * d1[:, 1:]) / det
    b = (e2 * d1[:, :1] - e1 * d2[:, :1]) / det
    metres = np.sqrt(np.maximum(np.linalg.norm(t, axis=1) * np.linalg.norm(b, axis=1), 1e-9))
    perpendicular = lambda x: x - n * np.sum(x * n, 1, keepdims=True)  # noqa: E731
    unit = lambda x: x / np.maximum(np.linalg.norm(x, axis=1, keepdims=True), 1e-9)  # noqa: E731
    t = unit(perpendicular(t))
    b = unit(perpendicular(b) - t * np.sum(perpendicular(b) * t, 1, keepdims=True))
    w = unit(world[hit])
    out = np.stack([np.sum(w * t, 1), np.sum(w * b, 1), np.maximum(np.sum(w * n, 1), 0.2)], 1)
    if extra is not None:
        size = owner.shape[0]
        gy, gx = np.gradient(extra)
        inner = np.zeros_like(owner, bool)
        inner[1:-1, 1:-1] = hit[1:-1, 1:-1] & hit[1:-1, :-2] & hit[1:-1, 2:] & hit[:-2, 1:-1] & hit[2:, 1:-1]
        slope = np.stack([gx, gy], -1)[hit] * size / np.maximum(metres, 1e-6)[:, None] * inner[hit][:, None]
        out[:, :2] -= np.clip(slope, -1.2, 1.2) * out[:, 2:]
    image = np.zeros((*owner.shape, 3), np.float32)
    image[..., 2] = 1
    image[hit] = unit(out)
    return image
