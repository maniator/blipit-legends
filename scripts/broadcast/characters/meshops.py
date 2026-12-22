"""Small mesh toolkit on triangle soups with shared vertices (numpy only)."""

import numpy as np


def triangulate(faces):
    out = []
    for f in faces:
        out += [[f[0], f[i], f[i + 1]] for i in range(1, len(f) - 1)]
    return np.array(out, int).reshape(-1, 3)


def compact(faces, *attributes):
    """Drops unused vertices; returns (used, faces, *attributes)."""
    used, inverse = np.unique(faces, return_inverse=True)
    return (used, inverse.reshape(faces.shape), *[a[used] for a in attributes])


def normals(v, f):
    a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
    n = np.cross(b - a, c - a)
    out = np.zeros_like(v)
    for k in range(3):
        np.add.at(out, f[:, k], n)
    return out / np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-12)


def edges(f):
    e = np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), axis=1)
    return np.unique(e, axis=0, return_counts=True)


def boundary(f, count):
    e, n = edges(f)
    mask = np.zeros(count, bool)
    mask[e[n == 1].ravel()] = True
    return mask


def smooth(values, f, steps, amount=0.5, fixed=None):
    """Uniform Laplacian smoothing of any per-vertex attribute."""
    e, _ = edges(f)
    out = np.asarray(values, float).copy()
    degree = np.bincount(e.ravel(), minlength=len(out)).astype(float)
    shape = (-1,) + (1,) * (out.ndim - 1)
    for _ in range(steps):
        total = np.zeros_like(out)
        np.add.at(total, e[:, 0], out[e[:, 1]])
        np.add.at(total, e[:, 1], out[e[:, 0]])
        step = (total / np.maximum(degree, 1).reshape(shape) - out) * amount
        if fixed is not None:
            step[fixed] = 0
        out += step
    return out


def hollows(v, f, n, steps):
    """How far each vertex sits below its surroundings, in metres; negative on ridges."""
    _, first, weld = np.unique(np.round(v, 5), axis=0, return_index=True, return_inverse=True)
    weld = weld.reshape(-1)  # patches repeat their seam vertices
    whole = v[first]
    return np.sum((smooth(whole, weld[f], steps) - whole)[weld] * n, axis=1)


def even_hems(v, f, steps):
    """Irons ragged open edges by smoothing each one along itself."""
    e, n = edges(f)
    rim = e[n == 1]
    out, count = v.copy(), np.bincount(rim.ravel(), minlength=len(v))
    for _ in range(steps):
        total = np.zeros_like(out)
        np.add.at(total, rim[:, 0], out[rim[:, 1]])
        np.add.at(total, rim[:, 1], out[rim[:, 0]])
        on = count == 2
        out[on] += (total[on] / 2 - out[on]) * 0.5
    moved = smooth(out - v, f, 12, fixed=count > 0)  # carry the cloth behind the edge along
    return v + moved


def subdivide(v, f, *attributes, levels=1, round_off=True):
    """Loop-style 1:4 split. `round_off` smooths positions the way Loop subdivision does."""
    attributes = [np.asarray(a, float) for a in attributes]
    for _ in range(levels):
        raw = np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), axis=1)
        e, inverse, uses = np.unique(raw, axis=0, return_inverse=True, return_counts=True)
        inverse = inverse.reshape(-1)
        n, t = len(v), len(f)
        mid = v[e].mean(axis=1)
        points = v
        if round_off:
            opposite = np.zeros_like(mid)
            np.add.at(opposite, inverse, v[np.concatenate([f[:, 2], f[:, 0], f[:, 1]])])
            inner = uses == 2
            mid[inner] = v[e[inner]].sum(axis=1) * 3 / 8 + opposite[inner] / 8
            edge = boundary(f, n)
            points = smooth(v, f, 1, 0.375, fixed=edge)
            rim = e[uses == 1]
            total, count = np.zeros_like(v), np.zeros(n)
            for a, b in ((0, 1), (1, 0)):
                np.add.at(total, rim[:, a], v[rim[:, b]])
                np.add.at(count, rim[:, a], 1)
            ok = count == 2
            points[ok] = v[ok] * 0.75 + total[ok] / 8
        v = np.concatenate([points, mid])
        attributes = [np.concatenate([a, a[e].mean(axis=1)]) for a in attributes]
        ab, bc, ca = (n + inverse[i * t : (i + 1) * t] for i in range(3))
        a, b, c = f.T
        f = np.concatenate([np.stack(x, 1) for x in ((a, ab, ca), (b, bc, ab), (c, ca, bc), (ab, bc, ca))])
    return (v, f, *attributes)


def clip(v, f, field, *attributes):
    """Keeps the part where field >= 0, cutting triangles along the zero line."""
    field = np.where(np.abs(field) < 1e-5, 1e-5, field)
    points, extra = [v], [[a] for a in attributes]
    cuts, faces, total = {}, [], len(v)

    def cut(i, j):
        nonlocal total
        key = (min(i, j), max(i, j))
        if key not in cuts:
            i, j = key
            t = field[i] / (field[i] - field[j])
            points.append((v[i] + (v[j] - v[i]) * t)[None])
            for store, a in zip(extra, attributes):
                store.append((a[i] + (a[j] - a[i]) * t)[None])
            cuts[key] = total
            total += 1
        return cuts[key]

    inside = field > 0
    count = inside[f].sum(axis=1)
    faces += f[count == 3].tolist()
    for tri in f[(count > 0) & (count < 3)]:
        keep = inside[tri]
        k = int(np.argmax(keep)) if keep.sum() == 1 else int(np.argmin(keep))
        a, b, c = tri[k], tri[(k + 1) % 3], tri[(k + 2) % 3]
        if keep.sum() == 1:
            faces.append([a, cut(a, b), cut(a, c)])
        else:
            ab, ac = cut(a, b), cut(a, c)
            faces += [[ab, b, c], [ab, c, ac]]
    v = np.concatenate(points)
    stacks = [np.concatenate(s) for s in extra]
    _, faces, v, *stacks = compact(np.array(faces), v, *stacks)
    return (v, faces, *stacks)


class Nearest:
    """Closest vertices through a coarse hash grid; enough for attribute transfer."""

    def __init__(self, points):
        from mathutils.kdtree import KDTree

        self.tree = KDTree(len(points))
        for i, p in enumerate(points):
            self.tree.insert(p, i)
        self.tree.balance()

    def blend(self, queries, values, k=6):
        """Inverse-distance blend of `values` at the k closest points."""
        out = np.zeros((len(queries), *values.shape[1:]))
        for i, q in enumerate(queries):
            hits = self.tree.find_n(q, k)
            w = np.array([1 / (h[2] + 1e-4) ** 2 for h in hits])
            out[i] = np.tensordot(w / w.sum(), values[[h[1] for h in hits]], axes=1)
        return out

    def distance(self, queries):
        return np.array([self.tree.find(q)[2] for q in queries])
