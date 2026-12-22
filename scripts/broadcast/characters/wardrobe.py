"""What players wear, cut from the avatars' clothes and sewn into a uniform. people.py writes the files."""

import grip
import headgear
import numpy as np
from athlete import MORPHS, REST
from garments import ramp
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from meshops import Nearest, clip, normals, smooth
from part import join
from PIL import Image, ImageFilter
from rocketbox import rounded, save
from scipy.spatial import KDTree
from skin import surface

OUT = REST.parents[4] / "public/broadcast/characters"
SLEEVE_END = 0.80  # fraction of the upper arm
KNEE_PANTS = 0.475  # lowest point of high-sock pants, metres


def neckline(v):
    """Metres outside the neck opening, seen from above: an oval with a soft V in front."""
    x, z = np.abs(v[:, 0]), v[:, 2] - 0.004
    front = 0.088 + 0.026 * np.clip(1 - x / 0.05, 0, 1)
    r = np.hypot(x / 0.080, z / np.where(z > 0, front, 0.060))
    return np.where(v[:, 1] > 1.38, (r - 1) * 0.075, 0.1)


def garments(tailor, wearer):
    """Shirt and slacks triangles of an avatar, told apart by where each sewn piece sits."""
    label, corners = wearer.islands(), wearer.raw[wearer.corner[wearer.f]]
    shirt, slacks, sleeve = (np.zeros(len(label), bool) for _ in range(3))
    for piece in np.unique(label[wearer.is_body]):
        mask = label == piece
        q = corners[mask].reshape(-1, 3)
        low, high = q.min(0), q.max(0)
        flap = np.abs(q[:, 0]).max() < 0.1 and low[1] > 1.4  # a loose collar tip
        if low[1] < 0.3 and 0.9 < high[1] < 1.15:
            slacks |= mask
        elif low[1] > 0.95 and high[1] > 1.2 and not flap:
            if high[0] < -0.1:
                sleeve |= mask
            elif low[0] < 0.1:
                shirt |= mask
    # The avatar's left sleeve has a hole at the shoulder, so the right one serves both sides.
    v, f, n, uv, w = wearer.cut(sleeve)
    swap = [wearer.names.index(b[:-2] + {"_l": "_r", "_r": "_l"}[b[-2:]] if b[-2:] in ("_l", "_r") else b) for b in wearer.names]
    trunk = wearer.cut(shirt)
    left = [v * [-1, 1, 1], f[:, ::-1], n * [-1, 1, 1], uv * [-1, 1] + [1, 0], w[:, swap]]
    # The trunk is not quite symmetric, so sew the reflected sleeve to the armhole that is there.
    armhole = KDTree(trunk[0])
    distance, at = armhole.query(left[0])
    sewn = np.isclose(armhole.query(v)[0], 0, atol=1e-4) & (distance < 0.02)
    for k in (0, 2, 4):
        left[k][sewn] = trunk[k][at[sewn]]
    return joined(trunk, (v, f, n, uv, w), left), wearer.cut(slacks)


def joined(*cloths):
    start = np.cumsum([0, *[len(c[0]) for c in cloths]])
    columns = [np.concatenate(x) for x in zip(*cloths)]
    columns[1] = np.concatenate([c[1] + s for c, s in zip(cloths, start)])
    return tuple(columns)


def jersey(tailor, wearer, cloth):
    v, f, n, uv, w = rounded(*cloth)
    arm = [i for i, b in enumerate(tailor.names) if b.split("_")[0] in ("upperarm", "lowerarm", "hand", *grip.FINGERS)]
    sleeve = lambda w: w[:, arm].sum(1) > 0.35  # noqa: E731
    field = np.minimum(np.where(sleeve(w), SLEEVE_END - tailor.along(v), 0.1), neckline(v))
    v, f, n, uv, w = clip(v, f, field, n, uv, w)
    # A short sleeve hangs a little off the arm.
    t = np.where(sleeve(w), tailor.along(v), 0)
    axis = (tailor.elbow - tailor.upper) / np.linalg.norm(tailor.elbow - tailor.upper)
    for side in (1, -1):
        m = v[:, 0] * side > 0.15
        q = v[m] * [side, 1, 1] - tailor.upper
        v[m] += (q - np.outer(q @ axis, axis)) * [side, 1, 1] * (0.24 * ramp(t[m], 0.15, 0.75))[:, None]
    n /= np.linalg.norm(n, axis=1, keepdims=True)
    # Shirts made for desk work pinch when an arm crosses the chest, so the pull is spread wider.
    _, first, weld = np.unique(np.round(v, 4), axis=0, return_index=True, return_inverse=True)
    weld = weld.reshape(-1)
    even = smooth(w[first], weld[f], 10)[weld]
    w = w + (even - w) * ramp(np.abs(v[:, 0]), 0.09, 0.15)[:, None]
    return v, f, n, uv, w


def neck_edge(shirt):
    """Points along the neck opening, wherever it was cut and wherever the shirt was already open."""
    v, f = shirt[:2]
    _, first, weld = np.unique(np.round(v, 5), axis=0, return_index=True, return_inverse=True)
    corner = weld.reshape(-1)[f]
    edges = np.sort(np.concatenate([corner[:, [0, 1]], corner[:, [1, 2]], corner[:, [2, 0]]]), 1)
    edges, count = np.unique(edges, axis=0, return_counts=True)
    a, b = np.moveaxis(v[first][edges[count == 1]], 1, 0)
    near = (np.abs(a[:, 0]) < 0.12) & (a[:, 1] > 1.47) & (b[:, 1] > 1.47)
    return np.concatenate([a[near] * (1 - t) + b[near] * t for t in np.linspace(0, 1, 6)])


def under_collar(shirt, depth=0.0035):
    """Sinks the raw edge of the neck opening inside the band that covers it."""
    v, f, n, uv, w = shirt
    away = KDTree(neck_edge(shirt)).query(v)[0]
    return v - n * depth * (1 - ramp(away, 0.004, 0.014))[:, None], f, n, uv, w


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


def undershirt(tailor, body, shirt):
    """The avatar's own vest, showing in the V of the neck and sunk under the jersey elsewhere."""
    v, f, n, uv, w = body
    v, f, n, uv, w = clip(v, f, np.minimum(np.minimum(0.15 - np.abs(v[:, 0]), v[:, 1] - 1.40), 1.532 - v[:, 1]), n, uv, w)
    cloth = BVHTree.FromPolygons(shirt[0].tolist(), shirt[1].tolist())
    past = ramp(neckline(v), -0.002, 0.012)
    v = v + n * 0.004 * (1 - past)[:, None]
    for i in range(len(v)):
        at, _, face, distance = cloth.find_nearest(Vector(v[i]))
        outward = shirt[2][shirt[1][face]].mean(0)
        height = (v[i] - np.array(at)) @ outward
        if distance < 0.08 and height > -0.012:
            v[i] += outward * (-0.012 - height) * past[i]
    return v, f, n, uv, w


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


def cloth_texture(image, normal):
    """R: brightness of the weave and folds. G: belt. B: buckle. The colors come from the team."""
    height, width = image.shape[:2]
    light = image @ np.array([0.3, 0.55, 0.15])
    y, x = np.mgrid[0:height, 0:width] / height
    shirt = (x > 0.29) & (x < 0.71)
    legs = ~shirt & (y < 0.41)
    base = np.where(legs, np.median(light[legs & (light > 0.35)]), np.median(light[shirt & (light > 0.25)]))
    waist = legs & (y < 0.030)
    belt = waist & (light < 0.33) & (y > 0.004)
    metal = waist & (np.abs(image[..., 0] - image[..., 2]) < 0.10) & (light > 0.45)
    folds = np.where(belt, 1 + (light - 0.17) * 1.5, light / base)
    folds = np.clip(np.where(legs, folds, 1 + (folds - 1) * 1.15), 0.25, 1.35)
    soft = lambda m: np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2)), float) / 255  # noqa: E731
    save(np.stack([folds / 1.4, soft(belt), soft(metal)], -1), OUT / "cloth.webp", (1024, 1024), 88)
    save(normal, OUT / "cloth-normal.webp", (1024, 1024), 88)
