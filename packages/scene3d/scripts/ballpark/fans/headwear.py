"""Caps, sunglasses and hand props: original geometry fitted to each head and hand."""

import numpy as np


def _grid(rows, cols, closed=True):
    out = []
    for r in range(rows - 1):
        for c in range(cols if closed else cols - 1):
            a, b = r * cols + c, r * cols + (c + 1) % cols
            out += [[a, b, a + cols], [b, b + cols, a + cols]]
    return np.array(out)


class Skull:
    """Distance from the head's centre to its surface in any direction."""

    def __init__(self, points, centre):
        d = points - centre
        self.centre = centre
        self.radius = np.linalg.norm(d, axis=1)
        self.direction = d / self.radius[:, None]

    def reach(self, directions, tightness=140):
        dot = directions @ self.direction.T
        w = np.exp((dot - dot.max(1, keepdims=True)) * tightness)
        return (w * self.radius).sum(1) / w.sum(1)


def _directions(around, down):
    """`around` 0 is the face, ±π the back; `down` 0 is the crown."""
    return np.stack(
        [np.sin(down) * np.sin(around), np.cos(down), np.sin(down) * np.cos(around)], axis=-1
    )


def _dome(skull, edge, thickness, size, crown_lean=-0.12):
    """A shell over the skull whose lower edge is `edge(around)` radians from the crown."""
    rows, cols = size
    a = np.linspace(-np.pi, np.pi, cols, endpoint=False)
    f = np.linspace(0, 1, rows)
    around, frac = np.meshgrid(a, f)
    down = frac * edge(around)
    d = _directions(around, down)
    d = d + np.array([0, 0, crown_lean]) * (1 - frac)[..., None]
    d = (d / np.linalg.norm(d, axis=-1, keepdims=True)).reshape(-1, 3)
    radius = skull.reach(d) + thickness(around, frac).reshape(-1)
    return skull.centre + d * radius[:, None], _grid(rows, cols), around.reshape(-1), frac.reshape(-1)


def cap_edge(around):
    """How far down a cap reaches, in radians from the crown."""
    return 1.24 + 0.14 * (np.abs(around) / np.pi) ** 1.5


def cap(skull, s, size):
    thick = lambda around, frac: (0.013 + 0.016 * np.cos(frac * np.pi / 2)) * s
    p, t, _, _ = _dome(skull, cap_edge, thick, size, crown_lean=0.05)
    return p, t


def brim(skull, s, size):
    """Curved bill that grows out of the cap's edge and runs back into it beside the temples."""
    rows, cols = size
    half = 0.98
    a = np.linspace(-half, half, cols)
    d = _directions(a, cap_edge(a) - 0.02)
    # Just inside the cloth of the cap, so that no skin shows between the two.
    root = skull.centre + d * (skull.reach(d) + 0.011 * s)[:, None]
    length = 0.074 * s * np.cos(a / half * np.pi / 2) ** 0.55
    points = []
    for depth in np.linspace(0, 1, rows):
        out = root.copy()
        out[:, 2] += depth * length
        out[:, 1] -= depth * length * (0.2 + 0.35 * (a / half) ** 2)
        points.append(out)
    p = np.concatenate(points)
    p = np.concatenate([p, p - [0, 0.004 * s, 0]])
    top = _grid(rows, cols, closed=False)[:, ::-1]
    n = rows * cols
    return p, np.vstack([top, top[:, ::-1] + n])


def shades(eyes, s):
    """Curved lenses that clear the brow and cheekbones, with arms back to the ears."""
    parts, middle = [], (eyes[0] + eyes[1]) / 2
    wrap = lambda x: 0.037 - 7.5 * x**2
    turn = np.linspace(0, 2 * np.pi, 14, endpoint=False)
    for side in (-1, 1):
        x = 0.0335 + 0.0285 * np.sign(np.cos(turn)) * np.abs(np.cos(turn)) ** 0.7
        y = 0.0215 * np.sign(np.sin(turn)) * np.abs(np.sin(turn)) ** 0.8 - 0.002
        rim = np.stack([side * x, y, wrap(x)], 1)
        lens = np.concatenate([rim, [[side * 0.0335, -0.002, wrap(0.0335) + 0.003]]])
        n = np.arange(len(turn))
        rim_pairs = [n, np.roll(n, -1)][::side]
        parts.append((middle + lens * s, np.stack([*rim_pairs, np.full(len(n), len(n))], 1)))
        arm = np.array([side * 0.068, 0.006, -0.036])
        parts.append(box(middle + arm * s, np.array([0.002, 0.004, 0.046]) * s))
    parts.append(box(middle + np.array([0, 0.007, 0.037]) * s, np.array([0.007, 0.0025, 0.002]) * s))
    return merge(parts)


def box(centre, half):
    corner = np.array([[x, y, z] for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)], float)
    faces = [[0, 1, 3], [0, 3, 2], [4, 6, 7], [4, 7, 5], [0, 4, 5], [0, 5, 1],
             [2, 3, 7], [2, 7, 6], [0, 2, 6], [0, 6, 4], [1, 5, 7], [1, 7, 3]]  # fmt: skip
    p, t = corner * half, np.array(faces)
    flat = p[t].reshape(-1, 3) + centre
    return flat, np.arange(len(flat)).reshape(-1, 3)


def _cylinder(centre, bottom, top, height, axis, cols=9):
    a = np.linspace(0, 2 * np.pi, cols, endpoint=False)
    axis = axis / np.linalg.norm(axis)
    u = np.cross(axis, [0.3, 0.2, 0.9])
    u /= np.linalg.norm(u)
    v = np.cross(axis, u)
    ring = np.outer(np.cos(a), u) + np.outer(np.sin(a), v)
    p = np.concatenate([
        centre - axis * height / 2 + ring * bottom,
        centre + axis * height / 2 + ring * top,
        [centre - axis * height / 2, centre + axis * height * 0.38],
    ])  # fmt: skip
    caps = [[2 * cols, (i + 1) % cols, i] for i in range(cols)]
    caps += [[2 * cols + 1, cols + i, cols + (i + 1) % cols] for i in range(cols)]
    return p, np.vstack([_grid(2, cols), caps])


def merge(parts):
    points, faces, start = [], [], 0
    for p, t in parts:
        points.append(p)
        faces.append(t + start)
        start += len(p)
    return np.concatenate(points), np.concatenate(faces)


def outward(p, t):
    """Flip a closed or dome-like piece if its faces point at its own centre."""
    a, b, c = (p[t[:, i]] for i in range(3))
    n = np.cross(b - a, c - a)
    return t if (n * (p[t].mean(1) - p.mean(0))).sum() > 0 else t[:, ::-1]


def hand_props(joints, s, fine):
    """Props sit in the right palm in the rest pose and follow that hand."""
    wrist, knuckle = joints["hand_r"], joints["middle_01_r"]
    along = knuckle - wrist
    along /= np.linalg.norm(along)
    across = joints["index_01_r"] - joints["pinky_01_r"]
    palm = np.cross(across, along)
    palm /= np.linalg.norm(palm)
    thumbward = across / np.linalg.norm(across)
    grip = knuckle + palm * 0.05 * s
    yield "cup", _cylinder(grip + thumbward * 0.03, 0.03, 0.043, 0.13, thumbward), "hand_r"
    # Phone: a slab whose face lies along the palm.
    p, t = box(np.zeros(3), np.array([0.037, 0.076, 0.005]))
    basis = np.stack([along, thumbward, np.cross(along, thumbward)], axis=1)
    yield "phone", (p @ basis.T + grip + along * 0.014 * s - palm * 0.022 * s, outward(p, t)), "hand_r"
    yield "snack", _cylinder(knuckle + along * 0.014 * s + palm * 0.034 * s, 0.017, 0.017, 0.15, thumbward, 7), "hand_r"
    yield "finger", _foam_finger(knuckle - along * 0.06, thumbward, along, np.cross(thumbward, along), fine), "hand_r"


# Half a metre of foam: a cuff, curled fingers, a thumb and the one that says who is number one.
FOAM = np.array([
    [-0.075, 0], [-0.085, 0.1], [-0.12, 0.15], [-0.128, 0.21], [-0.115, 0.24], [-0.085, 0.245], [-0.05, 0.262],
    [-0.01, 0.268], [0.022, 0.265], [0.034, 0.29], [0.034, 0.46], [0.047, 0.5], [0.08, 0.5], [0.095, 0.46],
    [0.1, 0.235], [0.112, 0.205], [0.152, 0.215], [0.17, 0.19], [0.155, 0.155], [0.1, 0.1], [0.08, 0],
])  # fmt: skip


# The corners that still show from further away.
FOAM_CORNERS = [0, 2, 4, 8, 11, 12, 14, 16, 17, 20]


def _foam_finger(root, across, along, out, fine):
    """A flat outline, front and back, with a rounded edge up close."""
    if not fine:
        outline = FOAM[FOAM_CORNERS]
        p = np.concatenate([root + np.outer(outline[:, 0], across) + np.outer(outline[:, 1], along) + out * z for z in (-0.03, 0.03)])
        face = np.array(_ears(outline))
        return p, np.vstack([face[:, ::-1], _grid(2, len(outline)), face + len(outline)])
    n = len(FOAM)
    turn = np.roll(FOAM, -1, 0) - np.roll(FOAM, 1, 0)
    inner = FOAM + np.stack([turn[:, 1], -turn[:, 0]], 1) / np.linalg.norm(turn, axis=1)[:, None] * 0.012
    layers = [(inner, -0.035), (FOAM, -0.02), (FOAM, 0.02), (inner, 0.035)]
    p = np.concatenate([root + np.outer(o[:, 0], across) + np.outer(o[:, 1], along) + out * z for o, z in layers])
    face = np.array(_ears(inner))
    return p, np.vstack([face[:, ::-1], _grid(4, n), face + 3 * n])


def _ears(outline):
    """Splits a clockwise outline into triangles by cutting off its corners."""
    cross = lambda a, b, c: (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    left, out = list(range(len(outline))), []
    while len(left) > 2:
        for i in range(len(left)):
            trio = [left[i - 1], left[i], left[(i + 1) % len(left)]]
            a, b, c = outline[trio]
            others = (outline[k] for k in left if k not in trio)
            if cross(a, b, c) < 0 and not any(
                cross(a, b, q) <= 0 and cross(b, c, q) <= 0 and cross(c, a, q) <= 0 for q in others
            ):
                out.append(trio)
                left.pop(i)
                break
        else:
            raise ValueError("the outline crosses itself")
    return out
