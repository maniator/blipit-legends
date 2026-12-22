"""Smooth solids from distance functions, meshed with surface nets. Used for leather goods."""

import numpy as np


def capsule(p, a, b, ra, rb=None):
    rb = ra if rb is None else rb
    a, b = np.asarray(a, float), np.asarray(b, float)
    ab = b - a
    t = np.clip((p - a) @ ab / (ab @ ab), 0, 1)
    return np.linalg.norm(p - a - t[..., None] * ab, axis=-1) - (ra + (rb - ra) * t)


def ellipsoid(p, centre, radii):
    q = (p - np.asarray(centre, float)) / np.asarray(radii, float)
    k = np.linalg.norm(q, axis=-1)
    return (k - 1) * min(radii)


def union(a, b, k=0.008):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)


def subtract(a, b, k=0.008):
    return -union(-a, b, k)


def surface(function, low, high, step):
    """Surface nets over the zero level set; returns vertices and triangles."""
    axes = [np.arange(l, h + step, step) for l, h in zip(low, high)]
    grid = np.stack(np.meshgrid(*axes, indexing="ij"), -1)
    d = function(grid)
    shape = np.array(d.shape)
    corners = np.array([[i, j, k] for i in (0, 1) for j in (0, 1) for k in (0, 1)])
    cell = lambda c: d[c[0] : shape[0] - 1 + c[0], c[1] : shape[1] - 1 + c[1], c[2] : shape[2] - 1 + c[2]]  # noqa: E731
    values = np.stack([cell(c) for c in corners], -1)
    active = (values.min(-1) < 0) & (values.max(-1) >= 0)
    index = -np.ones(active.shape, int)
    index[active] = np.arange(active.sum())
    vals = values[active]
    total, count = np.zeros((len(vals), 3)), np.zeros(len(vals))
    for a in range(8):
        for b in range(a + 1, 8):
            if np.abs(corners[a] - corners[b]).sum() != 1:
                continue
            cross = (vals[:, a] < 0) != (vals[:, b] < 0)
            t = np.where(cross, vals[:, a] / np.where(cross, vals[:, a] - vals[:, b], 1), 0)
            total += (corners[a] + (corners[b] - corners[a]) * t[:, None]) * cross[:, None]
            count += cross
    v = (np.argwhere(active) + total / count[:, None]) * step + np.asarray(low)
    faces = []
    for axis in range(3):
        u, w = (axis + 1) % 3, (axis + 2) % 3
        lo = [slice(None)] * 3
        hi = [slice(None)] * 3
        lo[axis], hi[axis] = slice(0, -1), slice(1, None)
        a, b = d[tuple(lo)] < 0, d[tuple(hi)] < 0
        for flip, hits in ((False, a & ~b), (True, ~a & b)):
            at = np.argwhere(hits)
            at = at[(at[:, u] > 0) & (at[:, w] > 0) & (at[:, u] < shape[u] - 1) & (at[:, w] < shape[w] - 1)]
            du, dw = np.eye(3, dtype=int)[u], np.eye(3, dtype=int)[w]
            q = [index[tuple((at - o).T)] for o in (du + dw, dw, 0 * du, du)]
            quad = np.stack(q if not flip else q[::-1], 1)
            faces += [quad[:, [0, 1, 2]], quad[:, [0, 2, 3]]]
    return v, np.concatenate(faces)
