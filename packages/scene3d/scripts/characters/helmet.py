"""Batting helmet, modeled as one solid: shell, molded brim, one ear flap, vents and foam lining.

The shape is a signed distance field, meshed and then reduced. Metres, y up, z forward; the flap
covers the left ear, which a right-handed batter turns to the pitcher. Others wear a reflection.
"""

import fast_simplification
import numpy as np
from matplotlib.path import Path as Outline
from part import Part, join
from scipy.ndimage import distance_transform_edt, gaussian_filter, map_coordinates
from skimage.measure import marching_cubes

CENTRE = np.array([0, 1.760, 0.047])
WIDE, HIGH, LONG = 0.1115, 0.1075, 0.1290
SHELL, FOAM = 0.0045, 0.012
EAR = (1.699, 0.036)  # y, z

# Side views, (z, y): what the shell covers with and without the ear flap.
SKY = [(-0.16, 1.95), (0.30, 1.95), (0.30, 1.757), (0.20, 1.755)]
NAPE = [(-0.05, 1.671), (-0.10, 1.672), (-0.16, 1.672)]
FLAP = [*SKY, (0.150, 1.753), (0.124, 1.741), (0.108, 1.722), (0.103, 1.690), (0.095, 1.660), (0.072, 1.640), (0.042, 1.638),
        (0.016, 1.648), (-0.012, 1.661), *NAPE]  # fmt: skip
OPEN = [*SKY, (0.150, 1.750), (0.124, 1.740), (0.105, 1.734), (0.080, 1.734), (0.056, 1.738), (0.036, 1.737), (0.018, 1.722),
        (0.004, 1.694), (-0.014, 1.672), *NAPE]  # fmt: skip
# Vents, as (turn, lift) from one end to the other, mirrored to both sides.
VENTS = [((0.40, 1.02), (0.52, 0.74)), ((1.0, 1.05), (1.12, 0.74)), ((2.72, 0.95), (2.68, 0.66)), ((2.10, 1.0), (2.10, 0.70))]
STEP, LOW_Z, LOW_Y = 0.0008, -0.14, 1.56


def both(a, b, k):
    """Smooth intersection of two distances over k metres."""
    h = np.clip(0.5 + 0.5 * (a - b) / k, 0, 1)
    return b + (a - b) * h + k * h * (1 - h)


def ease(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def dome(x, y, z):
    """Distance to the outer surface: a slightly squared egg on top, walls that hug the nape below."""
    up, z = y - CENTRE[1], z - CENTRE[2]
    low = np.clip(-up, 0, 0.13)
    long = LONG * (1 + 0.03 * ease(0, 0.1, z)) - ease(0, -0.06, z) * np.minimum(4 * low**2, 0.040)
    wide = WIDE * (1 - 0.22 * ease(0.02, 0.12, low) * ease(0, -0.09, z)) - 0.06 * low * ease(-0.02, 0.08, z)
    around = np.maximum(np.abs(x / wide) ** 2.12 + np.abs(z / long) ** 2.12, 1e-9)
    r = (around ** (2.25 / 2.12) + np.abs(np.maximum(up, 0) / HIGH) ** 2.25) ** (1 / 2.25)
    return (r - 1) * np.sqrt(x * x + z * z + np.maximum(up, 0) ** 2) / np.maximum(r, 1e-6)


def region(points):
    """Distance to a smooth closed outline, sampled on a grid."""
    p, curve = np.array(points), []
    for i in range(len(p)):
        a, b, c, d = p[i - 1], p[i], p[(i + 1) % len(p)], p[(i + 2) % len(p)]
        for t in np.linspace(0, 1, 16, endpoint=False):
            curve.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t**3))
    z, y = np.meshgrid(np.arange(LOW_Z, 0.28, STEP), np.arange(LOW_Y, 1.90, STEP))
    inside = Outline(curve).contains_points(np.c_[z.ravel(), y.ravel()]).reshape(z.shape)
    return gaussian_filter((distance_transform_edt(~inside) - distance_transform_edt(inside)) * STEP, 1.5)


class Helmet:
    def __init__(self):
        self.flap, self.open = region(FLAP), region(OPEN)

    def edge(self, x, y, z):
        at = [(y - LOW_Y) / STEP, (z - LOW_Z) / STEP]
        flap, bare = (map_coordinates(side, at, order=1, mode="nearest") for side in (self.flap, self.open))
        t = ease(-0.012, 0.012, x)
        return flap * t + bare * (1 - t)

    def shell(self, x, y, z):
        d = dome(x, y, z)
        solid = both(d, self.edge(x, y, z), 0.0025)
        solid = -both(-solid, -brim(x, y, z), 0.007)
        solid = both(solid, -(d + SHELL), 0.0014)
        ear = np.where(x > 0, np.hypot(y - EAR[0], z - EAR[1]) - 0.0135, 9)
        return both(both(solid, -ear, 0.0025), -vents(x, y, z), 0.0020)

    def foam(self, x, y, z):
        d = dome(x, y, z) + SHELL
        solid = both(both(d - 0.0004, -(d + FOAM), 0.004), self.edge(x, y, z) + 0.003, 0.007)
        ear = np.where(x > 0, np.hypot(y - EAR[0], z - EAR[1]) - 0.034, 9)
        return both(solid, -ear, 0.006)


def brim(x, y, z):
    ahead = z - 0.085  # starts inside the shell wall
    plan = ((np.abs(x) / 0.093) ** 2.5 + (np.maximum(ahead, 0) / 0.155) ** 2.5) ** 0.4
    out = np.maximum(z - 0.165, 0)
    height = 1.760 - 0.20 * out - 1.1 * out**2 - 2.3 * x * x + 0.004 * ease(0.15, 0.18, z)
    return both(np.abs(y - height) * 0.95 - 0.0021, np.maximum((plan - 1) * 0.09, -ahead), 0.0035)


def vents(x, y, z):
    radii = np.array([WIDE, HIGH, LONG])
    q = np.stack([np.abs(x) / WIDE, (y - CENTRE[1]) / HIGH, (z - CENTRE[2]) / LONG])
    q = q / np.maximum(np.linalg.norm(q, axis=0), 1e-9) * radii.reshape(-1, *[1] * x.ndim)
    out = np.full(x.shape, 9.0)
    for start, end in VENTS:
        a, b = np.array(start), np.array(end)
        row = [a + (b - a) * k for k in np.linspace(0, 1, 5)]
        row = [np.array([np.sin(t) * np.cos(p), np.sin(p), np.cos(t) * np.cos(p)]) * radii for t, p in row]
        for a, b in zip(row, row[1:]):
            d = b - a
            t = np.clip(sum((q[i] - a[i]) * d[i] for i in range(3)) / (d @ d), 0, 1)
            out = np.minimum(out, np.sqrt(sum((q[i] - a[i] - t * d[i]) ** 2 for i in range(3))) - 0.0055)
    return out


def mesh(field, triangles, step=0.00125):
    axes = [np.arange(-0.125, 0.1251, step), np.arange(1.60, 1.885, step), np.arange(-0.10, 0.255, step)]
    v, f, _, _ = marching_cubes(field(*np.meshgrid(*axes, indexing="ij")).astype(np.float32), 0, spacing=(step,) * 3)
    v, f = fast_simplification.simplify((v + [a[0] for a in axes]).astype(np.float32), f.astype(np.int32), target_count=triangles, agg=3)
    v = v.astype(float)

    def slope(p, e=0.0006):
        return np.stack([field(*(p + e * axis).T) - field(*(p - e * axis).T) for axis in np.eye(3)], 1) / (2 * e)

    for _ in range(2):  # settle reduced vertices back onto the surface
        n = slope(v)
        v -= n * np.clip(field(*v.T) / np.maximum((n * n).sum(1), 0.1), -0.0008, 0.0008)[:, None]
    n = slope(v)
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-6)
    facing = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    return v, (f[:, ::-1] if np.sum(facing * n[f[:, 0]]) < 0 else f), n


def helmet(carry):
    """`carry(v)` gives weights and shapes for something fixed to the head."""
    shape = Helmet()
    pieces = []
    for name, field, triangles, zone in (("shell", shape.shell, 9000, "helmet"), ("foam", shape.foam, 2200, "lining")):
        v, f, n = mesh(field, triangles)
        pieces.append(Part(name, v, f, *carry(v), zone, n=n, atlas="plain"))
    return join("helmet", *pieces)
