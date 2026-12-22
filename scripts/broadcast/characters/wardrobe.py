"""Hats, and what shows at the neck. people.py writes the files."""

import headgear
import numpy as np
from athlete import MORPHS
from garments import neckline, ramp
from meshops import Nearest, clip, normals
from part import join
from skin import surface


def neck_edge(shirt):
    """Points along the neck opening, wherever it was cut and wherever the shirt was already open."""
    v, f = shirt[:2]
    _, first, weld = np.unique(np.round(v, 5), axis=0, return_index=True, return_inverse=True)
    corner = weld.reshape(-1)[f]
    edges = np.sort(np.concatenate([corner[:, [0, 1]], corner[:, [1, 2]], corner[:, [2, 0]]]), 1)
    edges, count = np.unique(edges, axis=0, return_counts=True)
    a, b = np.moveaxis(v[first][edges[count == 1]], 1, 0)
    near = (np.abs(a[:, 0]) < 0.12) & (a[:, 1] > 1.42) & (b[:, 1] > 1.42)
    return np.concatenate([a[near] * (1 - t) + b[near] * t for t in np.linspace(0, 1, 6)])


def collar(tailor, shirt, wide=0.018, thick=0.0036, count=96):
    """A rolled band sewn along the neck opening."""
    v, _, n, _, w = shirt
    q = neck_edge(shirt)
    around = np.arctan2(q[:, 0], q[:, 2] - 0.004)
    ring = []
    for t in np.linspace(-np.pi, np.pi, 121)[:-1]:
        d = np.arctan2(np.sin(around - t), np.cos(around - t))
        k = np.exp(-((d / 0.09) ** 2)) + 1e-12
        ring.append((q * k[:, None]).sum(0) / k.sum())
    ring = np.array([*ring, ring[0]])
    length = np.r_[0, np.cumsum(np.linalg.norm(np.diff(ring, axis=0), axis=1))]
    t = np.linspace(0, length[-1], count, endpoint=False)
    line = np.stack([np.interp(t, length, ring[:, k]) for k in range(3)], 1)
    for _ in range(3):
        line = (np.roll(line, 1, 0) + 2 * line + np.roll(line, -1, 0)) / 4
    near = Nearest(v)
    out = near.blend(line, n, 4)
    for _ in range(40):  # the front is two layers of cloth, and their folds would twist the band
        out = (np.roll(out, 1, 0) + 2 * out + np.roll(out, -1, 0)) / 4
    out /= np.linalg.norm(out, axis=1, keepdims=True)
    up = np.cross(np.roll(line, -1, 0) - np.roll(line, 1, 0), out)
    up /= np.linalg.norm(up, axis=1, keepdims=True) * np.sign(up[:, 1].mean())
    profile = [(-0.55, 0.35), (-0.5, 0.9), (-0.2, 1.1), (0.2, 1.1), (0.5, 0.8), (0.55, 0), (0.45, -0.9), (0.1, -1.2)]
    points = np.concatenate([line + up * wide * a + out * thick * b for a, b in profile])
    f = np.array(headgear.grid_faces(len(profile), count, True))
    facing = normals(points, f)
    if (facing[count * 2 : count * 3] * out).sum() < 0:
        f, facing = f[:, ::-1], -facing
    return points, f, facing, np.zeros((len(points), 2)), near.blend(points, w, 3)


def undershirt(body):
    """The avatar's own vest, showing in the V of the neck. The collar covers its edge."""
    v, f, n, uv, w = body
    inside = np.minimum(0.004 - neckline(v), 1.532 - v[:, 1])
    v, f, n, uv, w = clip(v, f, np.minimum(inside, v[:, 1] - 1.40), n, uv, w)
    return v + n * 0.004 * ramp(-neckline(v), -0.004, 0.008)[:, None], f, n, uv, w


class HatBlock(headgear.Skull):
    """One smooth egg through the scalp, so that every hat sits the same on every head."""

    def __init__(self, athlete):
        super().__init__(athlete)
        v = surface(athlete, "body")[0]
        eye = self.mark["eye"][1]
        q = v[(np.abs(v[:, 0]) < 0.079) & (v[:, 1] > eye + 0.022)] - self.centre
        reach = np.linalg.norm(q, axis=1)
        d = self.basis(q / reach[:, None])
        self.fit = np.linalg.lstsq(d, reach, rcond=None)[0]
        self.over = np.quantile(reach - d @ self.fit, 0.80)

    @staticmethod
    def basis(d):
        x, y, z = np.abs(d[:, 0]), d[:, 1], d[:, 2]
        return np.stack([1 + 0 * x, y, z, x * x, y * y, z * z, y * z, x * x * y, x * x * z, z**3, y**3], 1)

    def support(self, directions, ears=False):
        d = directions.copy()
        d[:, 1] = np.maximum(d[:, 1], -0.15)
        r = self.basis(d / np.linalg.norm(d, axis=1, keepdims=True)) @ self.fit + self.over
        return r, r

    def carry(self, v):
        """Heads don't change with the build, so neither do hats."""
        return super().carry(v)[0], np.zeros((len(v), len(MORPHS), 3))


def cap(block):
    eye = block.mark["eye"][1]
    rim = lambda t: eye + 0.036 - 0.040 * (1 - np.cos(t)) / 2  # noqa: E731
    v, f = headgear.dome(block, 0.0060, rim, lambda t: 0.012 + 0.010 * np.cos(t), rows=18)
    parts = [headgear.shell_part(block, "crown", "cap", v, f, 0.003)]
    parts += headgear.visor(block, "bill", "bill", v, 13, length=0.068, droop=0.26, curve=0.036, spread=0.015)
    parts.append(headgear.knob(block, v[-1], 0.0065, "button"))
    out = join("cap", *parts)
    out.uv, out.atlas = np.zeros((len(out.v), 2)), "plain"
    return out


