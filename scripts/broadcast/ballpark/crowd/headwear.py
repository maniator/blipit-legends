"""Hair, caps, sunglasses and hand props: original geometry fitted to each generated head."""

import numpy as np

from skeleton import INDEX, BONES


def _bound(count, bone):
    w = np.zeros((count, len(BONES)))
    w[:, INDEX[bone]] = 1
    return w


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


def hairline(front, side, back):
    """Edge angle that is high on the forehead, passes the ears and drops to the nape."""

    def edge(around):
        x = np.abs(around) / np.pi
        return np.interp(x, [0, 0.2, 0.33, 0.46, 0.6, 1], [front, front * 1.03, side * 0.93, side, back * 0.95, back])

    return edge


def _hair(skull, style, scale, size):
    """Returns a shell, plus any hanging length behind the shoulders."""
    s = scale
    edge = hairline(style.get("front", 0.98), style.get("side", 1.62), style.get("back", 2.2))
    top, side, taper = style.get("top", 0.022), style.get("sides", 0.012), style.get("taper", 0.002)

    def thickness(around, frac):
        body = np.interp(frac, [0, 0.45, 0.8, 1], [top, top, side, taper])
        swell = style.get("curl", 0) * np.sin(around * 9 + frac * 7) * np.sin(frac * 23)
        part = -0.005 * np.exp(-(((around - 0.55) / 0.16) ** 2)) * (frac > 0.2) * style.get("parted", 0)
        return (body + swell * (frac > 0.05) + part) * s

    p, t, around, frac = _dome(skull, edge, thickness, size)
    length = style.get("length", 0)
    if length:
        p, t = _curtain(p, t, around, frac, length * s, style.get("wrap", 0.74), skull, s)
    if style.get("tail"):
        q, u = _tail(skull, style["tail"] * s, s, size)
        t = np.vstack([t, u + len(p)])
        p = np.vstack([p, q])
    return p, t


def _curtain(p, t, around, frac, length, wrap, skull, s):
    """Lets the lower edge fall: longest at the back, framing the face at the sides."""
    behind = np.clip((np.abs(around) / np.pi - (1 - wrap)) / 0.16, 0, 1)
    lower = np.clip((frac - 0.55) / 0.45, 0, 1)
    fall = behind * lower**1.2 * length
    p = p.copy()
    p[:, 1] -= fall
    drop = np.clip((skull.centre[1] - 0.05 * s - p[:, 1]) / (0.2 * s), 0, 1)
    p[:, 2] -= drop * 0.018 * s * (np.cos(around) < 0)
    outward = np.sign(p[:, 0] - skull.centre[0]) * behind * lower * 0.012 * s
    p[:, 0] += outward * (np.abs(p[:, 0] - skull.centre[0]) > 0.03 * s)
    return p, t


def _tail(skull, length, s, size):
    rows, cols = (6, 7) if size[1] > 20 else (3, 3)
    f = np.linspace(0, 1, rows)
    a = np.linspace(0, 2 * np.pi, cols, endpoint=False)
    width = np.interp(f, [0, 0.25, 0.7, 1], [0.014, 0.03, 0.026, 0.006]) * s
    start = skull.centre + np.array([0, 0.035, -0.1]) * s
    y = start[1] - length * f**1.4
    z = start[2] - (0.045 * np.sin(f * 2.6)) * s
    ring = np.stack([np.cos(a), np.zeros(cols), np.sin(a)], axis=1)
    p = np.concatenate([[start[0], yy, zz] + ring * w for yy, zz, w in zip(y, z, width)])
    return p, _grid(rows, cols)[:, ::-1]


def _cap(skull, s, size):
    edge = lambda around: 1.24 + 0.14 * (np.abs(around) / np.pi) ** 1.5
    thick = lambda around, frac: (0.013 + 0.016 * np.cos(frac * np.pi / 2)) * s
    p, t, around, frac = _dome(skull, edge, thick, size, crown_lean=0.05)
    return p, t


def _brim(cap_points, skull, s, size):
    """Curved bill starting on the cap's front edge."""
    rows, cols = size
    a = np.linspace(-0.95, 0.95, cols)
    f = np.linspace(0, 1, rows)
    front = cap_points[len(cap_points) * 2 // 3 :]
    base_y = front[front[:, 2] > front[:, 2].max() - 0.012 * s, 1].min() + 0.004 * s
    points = []
    for depth in f:
        d = _directions(a, np.full(cols, 1.24))
        root = skull.centre + d * (skull.reach(d) + 0.011 * s)[:, None]
        out = root.copy()
        out[:, 1] = base_y - 0.02 * s * (a / 0.95) ** 2 - depth * 0.014 * s
        out[:, 2] += depth * 0.088 * s * np.cos(a * 1.2)
        points.append(out)
    p = np.concatenate(points)
    p = np.concatenate([p, p - [0, 0.004 * s, 0]])
    top = _grid(rows, cols, closed=False)[:, ::-1]
    n = rows * cols
    return p, np.vstack([top, top[:, ::-1] + n])


def _shades(eyes, s):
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
        parts.append(_box(middle + arm * s, np.array([0.002, 0.004, 0.046]) * s))
    parts.append(_box(middle + np.array([0, 0.007, 0.037]) * s, np.array([0.007, 0.0025, 0.002]) * s))
    return merge(parts)


def _box(centre, half):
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


def _hand_props(joints, s):
    """Props sit in the right palm in the rest pose and follow that hand."""
    wrist, knuckle = joints["hand_r"], joints["middle_01_r"]
    along = knuckle - wrist
    along /= np.linalg.norm(along)
    across = joints["index_01_r"] - joints["pinky_01_r"]
    palm = np.cross(across, along)
    palm /= np.linalg.norm(palm)
    thumbward = across / np.linalg.norm(across)
    grip = knuckle + palm * 0.045 * s
    yield "cup", _cylinder(grip + thumbward * 0.03, 0.03, 0.043, 0.13, thumbward), "hand_r"
    # Phone: a slab whose face lies along the palm.
    p, t = _box(np.zeros(3), np.array([0.037, 0.076, 0.005]))
    basis = np.stack([along, thumbward, np.cross(along, thumbward)], axis=1)
    yield "phone", (p @ basis.T + grip - palm * 0.012, outward(p, t)), "hand_r"
    yield "snack", _cylinder(knuckle + along * 0.04 + palm * 0.02, 0.016, 0.016, 0.14, thumbward + along * 0.2, 7), "hand_r"
    finger = [_cylinder(knuckle + along * 0.08, 0.075, 0.1, 0.24, along, 8), _cylinder(knuckle + along * 0.32 + thumbward * 0.04, 0.045, 0.032, 0.28, along, 8)]
    yield "finger", merge(finger), "hand_r"


# Rows and columns of each shell, near to far. The farthest figures wear one hair shape only and
# no separate cap: the shader tints their hair with the cap colour instead.
HAIR_GRID = [(11, 28), (4, 9), (3, 6), (3, 5)]
CAP_GRID = [(8, 24), (4, 9), (3, 6), None]
BRIM_GRID = [(4, 9), (2, 3), (2, 2), None]


def pieces(library, shape, joints, spec, level):
    from body import Piece  # circular by design: body assembles, headwear decorates

    ids = np.unique(np.array(library.faces["body"]))
    head_points = shape[ids]
    joint = joints["head"]
    head_points = head_points[head_points[:, 1] > joint[1] - 0.03]
    crown, chin = head_points[:, 1].max(), joint[1]
    s = spec.get("head_scale", (np.ptp(head_points[:, 1]) / 0.235))
    eyes = [shape[np.unique(library.faces[f"helper-{k}-eye"])].mean(0) for k in "lr"]
    centre = np.array([0, crown - 0.115 * s, (eyes[0][2] + head_points[:, 2].min()) / 2])
    skull = Skull(head_points, centre)
    out = []

    def add(part, geometry, bone="head", tint=None):
        p, t = geometry
        shade = np.ones(len(p)) if tint is None else tint
        height = (p[:, 1] - p[:, 1].min()) / np.ptp(p[:, 1])
        out.append(Piece(part, p, t, _bound(len(p), bone), height, shade))

    if level >= 2:
        chin_edge = lambda around: np.full_like(around, 2.75)
        size = (5, 6) if level == 2 else (4, 5)
        p, t, around, frac = _dome(skull, chin_edge, lambda a, f: 0 * a, size, 0)
        neck = frac == 1  # the last ring becomes the neck, tucked into the collar
        ring = _directions(around[neck], np.full(neck.sum(), np.pi / 2)) * 0.052 * s
        p[neck] = joints["neck_01"] + ring
        add("skin", (p, outward(p, t)))
    for letter, style in zip("abc" if level < 3 else "a", spec["hair"]):
        p, t = _hair(skull, style, s, HAIR_GRID[level])
        height = (p[:, 1] - p[:, 1].min()) / np.ptp(p[:, 1])
        add("hair_" + letter, (p, outward(p, t)), tint=0.72 + 0.28 * height)
    if CAP_GRID[level]:
        cap, t = _cap(skull, s, CAP_GRID[level])
        add("cap", (cap, outward(cap, t)))
        add("brim", _brim(cap, skull, s, BRIM_GRID[level]))
    if level == 0:
        add("shades", _shades(np.array(eyes), s))
        for eye in eyes:
            ball, faces = _eyeball(eye, 0.0135 * s)
            add("eye", (ball, faces), tint=_iris(ball, eye))
    hand = np.linalg.norm(joints["middle_01_r"] - joints["hand_r"]) / 0.1
    for part, (p, t), bone in _hand_props(joints, hand):
        add(part, (p, outward(p, t)), bone)
    if spec.get("vendor"):
        chest = joints["spine_03"]
        add("tray", _box(chest + np.array([0, -0.16, 0.42]), np.array([0.24, 0.05, 0.16])), "spine_02")
    return out


def _eyeball(centre, r):
    rows, cols = 7, 10
    f = np.linspace(0, np.pi / 2, rows)
    a = np.linspace(0, 2 * np.pi, cols, endpoint=False)
    p = np.concatenate([np.stack([np.sin(x) * np.cos(a), np.sin(x) * np.sin(a), np.full(cols, np.cos(x))], 1) for x in f])
    p = centre + p * r
    return p, _grid(rows, cols)


def _iris(ball, centre):
    d = np.hypot(ball[:, 0] - centre[0], ball[:, 1] - centre[1]) / np.ptp(ball[:, 0])
    return np.where(d < 0.24, 0.15, 1.0)
