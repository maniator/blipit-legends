"""The catcher's mitt: sculpted finely as a distance field, then read like the scans of the other gear.

Everything is in the frame of the left hand (see `equipment.Hand`), in metres: x toward the little
finger, y toward the fingertips, z out of the palm. `turn` goes round the pocket from the top, toward
the little finger. No real maker's mitt was copied.
"""

import numpy as np
from equipment import WRIST
from garments import ramp
from part import Part
from scans import Scan, reduced
from sdf import capsule, ellipsoid, subtract, union
from skimage.measure import marching_cubes

POCKET = np.array([-0.020, 0.105, 0.030])
ROUND = np.array([0.092, 0.106])  # from the middle of the pocket to the middle of the padding
WEB = -0.78, 0.0  # between thumb and fingers
THUMB, FINGERS, HEEL = 0.029, 0.027, 0.0305  # thickness of the padding, as a radius
HINGES = -2.55, 2.15  # where the heel folds as the mitt closes
LACES = np.concatenate([np.arange(0.24, 2.0, 0.27), np.arange(-1.02, -2.4, -0.27)])
STEP = 0.0011


def bump(x, width):
    return np.exp(-((x / width) ** 2))


def padding(turn):
    """Radius of the padding round the pocket: none where the web is."""
    heel = ramp(np.abs(turn), 1.9, 2.6)
    side = np.where(turn > -0.4, FINGERS, THUMB)
    ends = ramp(turn, WEB[1] - 0.05, WEB[1] + 0.13) + ramp(-turn, -WEB[0] - 0.05, -WEB[0] + 0.13)
    return (side + (HEEL - side) * heel) * np.clip(ends, 0, 1) ** 0.4 - 0.004 * (ends < 0.02)


def frame(p):
    """Where a point is, seen from the ring of padding."""
    x, y = p[..., 0] - POCKET[0], p[..., 1] - POCKET[1]
    turn = np.arctan2(x / ROUND[0], y / ROUND[1])
    ring = np.stack([ROUND[0] * np.sin(turn), ROUND[1] * np.cos(turn)], -1)
    far = np.hypot(ring[..., 0], ring[..., 1])
    out = np.hypot(x, y) - far
    up = p[..., 2] - (POCKET[2] + 0.010 + 0.016 * np.cos(turn))
    return turn, out, up, far


def web_sheet(out, up, turn):
    """The web is a flat panel that hangs back from the ball, with a bound edge at the top."""
    across = np.clip((turn - WEB[0]) / (WEB[1] - WEB[0]), 0, 1)
    sag = -0.006 - 0.033 * np.clip((0.026 - out) / 0.092, 0, 1) ** 1.6 - 0.004 * np.sin(np.pi * across)
    side = np.maximum(WEB[0] - 0.10 - turn, turn - WEB[1] - 0.10) * 0.1
    panel = np.maximum.reduce([np.abs(up - sag) - 0.0040, out - 0.026, -0.072 - out, side])
    edge = np.maximum(np.hypot(out - 0.026, up - sag) - 0.0062, side)
    return np.minimum(panel, edge), up - sag, across


def details(p):
    """Distance to the leather, and what lies at each point."""
    turn, out, up, far = frame(p)
    thick = padding(turn)
    # Padding is wider than it is high, and leans in over the pocket.
    pad = np.hypot(out / 1.12, up) - thick
    shell = ellipsoid(p, POCKET - [0, 0, 0.012], (0.096, 0.108, 0.024))
    d = union(pad, shell, 0.012)
    # The fingers show on the back, side by side under one piece of leather.
    for base, tip in (((-0.034, 0.075), (-0.028, 0.185)), ((-0.006, 0.08), (0.008, 0.196)), ((0.020, 0.075), (0.040, 0.184)), ((0.042, 0.062), (0.066, 0.158))):
        d = union(d, capsule(p, (*base, 0.004), (*tip, 0.016), 0.0135, 0.0125), 0.006)
    cuff = capsule(p, (-0.030, 0.000, 0.012), (0.030, 0.000, 0.012), 0.027)
    # The strap closes the back of the hand above the wrist, which bends freely below it.
    strap = ellipsoid(p, (0.002, 0.024, 0.002), (0.050, 0.022, 0.040))
    d = union(union(d, cuff, 0.016), strap, 0.010)
    bowl = ellipsoid(p, POCKET + [-0.004, 0.004, 0.050], (0.087, 0.100, 0.0635))
    d = subtract(d, bowl, 0.014)
    d = subtract(d, ellipsoid(p, *WRIST), 0.004)
    # The back is open above the wrist strap.
    slot = ellipsoid(p, (0.004, 0.050, -0.012), (0.036, 0.0065, 0.012))
    d = subtract(d, slot, 0.003)

    front = ramp(up, -0.004, 0.004)
    seam = front * bump(out + thick * 0.80, 0.0016) * (thick > 0.012)
    hinge = sum(bump((turn - at + 1.1 * out) * far, 0.0030) for at in HINGES) * front * ramp(out, -0.045, -0.02)
    # Leather creases where it folds, along lines that run out of the pocket from the heel.
    heel = np.arctan2(p[..., 0] - POCKET[0], p[..., 1] + 0.01)
    crease = bump(np.sin(heel * 11 + 1.2 * np.sin(p[..., 1] * 60)), 0.16) * front * ramp(-out, 0.02, 0.05)
    grooves = 0.0022 * seam + 0.0040 * hinge + 0.0006 * crease
    d = d + grooves

    round_pad = np.arctan2(up, out / 1.12)  # 0 at the outside, a quarter turn at the front
    padded = thick > 0.018
    welt = np.where(padded, np.hypot(np.hypot(out / 1.12, up) - thick, (round_pad + 0.15) * thick) - 0.0022, 1)
    welt = np.where(np.abs(turn) < 2.7, welt, 1)
    near = np.min([np.abs(turn - at) for at in LACES], 0) * far
    wrap = np.maximum.reduce([pad - 0.0017, near - 0.0027, (np.abs(round_pad - 0.05) - 0.85) * 0.02])
    wrap = np.where(padded, wrap, 1)
    holes = padded * bump(near, 0.0030) * bump((round_pad - 0.96) * thick, 0.0030)

    web, height, across = web_sheet(out, up, turn)
    lines = np.minimum(np.abs(across - 0.5) * 0.075, np.minimum(np.abs(across - 0.14), np.abs(across - 0.86)) * 0.075)
    stitched = bump(lines, 0.0014) * (np.abs(turn + 0.39) < 0.5)
    web = web + 0.0012 * stitched
    d = union(d, web, 0.004)
    # Rawhide ties the web to the padding on both sides, and crosses down its middle.
    ties = np.full(d.shape, 1.0)
    for at in WEB:
        for row in (-0.036, -0.018, 0.000, 0.018):
            along = (turn - at) * (far + row)
            tie = np.maximum(np.hypot(out - row - 0.35 * along, np.maximum(np.abs(height) - 0.0058, 0)) - 0.0026, np.abs(along) - 0.0125)
            ties = np.minimum(ties, np.where(np.abs(height) < 0.016, tie, 1))
    middle = (across - 0.5) * 0.075
    for row in np.arange(-0.042, 0.02, 0.0125):
        for lean in (0.8, -0.8):
            cross = np.maximum(np.hypot(out - row - lean * middle, np.abs(height) - 0.0046) - 0.0019, np.abs(middle) - 0.0065)
            ties = np.minimum(ties, cross)
    lace = np.minimum(np.minimum(wrap, ties), welt)
    return np.minimum(d, lace), lace < d, grooves + 0.003 * holes, slot, front * ramp(-out, 0.03, 0.09)


def sculpt():
    low, high = np.array([-0.160, -0.045, -0.040]), np.array([0.125, 0.262, 0.105])
    axes = [np.arange(a, b, STEP) for a, b in zip(low, high)]
    grid = lambda x: np.stack(np.meshgrid([x], *axes[1:], indexing="ij"), -1)[0]  # noqa: E731
    field = np.stack([details(grid(x))[0].astype(np.float32) for x in axes[0]])
    v, f, _, _ = marching_cubes(field, 0, spacing=(STEP,) * 3)
    v = v + low
    f = f[:, ::-1] if ((v[f[:, 0]] - v.mean(0)) * np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])).sum() < 0 else f
    points = np.concatenate([v, v[f].mean(1)])
    h = 0.0006
    facing = np.stack([details(points + h * e)[0] - details(points - h * e)[0] for e in np.eye(3)], 1)
    facing /= np.maximum(np.linalg.norm(facing, axis=1, keepdims=True), 1e-9)
    _, laced, grooves, slot, worn = details(points)
    # Leather nearby keeps the light out.
    open_sky = np.mean([np.clip(details(points + facing * r)[0] / r, 0, 1) for r in (0.004, 0.010, 0.022, 0.040)], 0)
    shade = 0.28 + 0.62 * open_sky ** 0.8
    shade *= 1 - 0.50 * np.clip(grooves / 0.0025, 0, 1)
    mottle = np.sin(points @ [71, 43, 90]) * np.sin(points @ [-38, 88, 51] + 1) + 0.5 * np.sin(points @ [190, -160, 120])
    shade *= (1 + 0.035 * mottle) * (1 - 0.16 * worn)
    inside = np.minimum(ellipsoid(points, *WRIST), slot)
    shade *= 1 - 0.65 * ramp(-inside, -0.0045, -0.001)
    rough = 0.60 - 0.10 * worn + 0.10 * laced
    return Scan(v, f, points, facing, np.stack([np.clip(shade, 0.12, 1), laced * 1.0, rough], 1))


def mitt(hand, names, shapes):
    scan = sculpt()
    scan.move(hand.axes.T, hand.origin)
    v, f, n, patches = reduced(scan, 2400)
    q = (v - hand.origin) @ hand.axes.T
    w = np.zeros((len(v), len(names)))
    w[:, names.index("fingers_l")] = 0.4 * ramp(q[:, 1], 0.10, 0.18) * ramp(q[:, 0], -0.05, 0.0)
    w[:, names.index("thumb_l")] = 0.4 * ramp(-q[:, 0], 0.06, 0.10) * ramp(q[:, 1], 0.05, 0.12)
    w[:, names.index("hand_l")] = 1 - w.sum(1)
    part = Part("mitt", v, f, w, np.zeros((len(v), shapes, 3)), "glove", n=n, density=1.3)
    part.patches, part.scan = patches, scan
    return part
