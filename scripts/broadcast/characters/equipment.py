"""Gloves, protective gear and the bat."""

import numpy as np
from athlete import MORPHS
from clothing import garment, left_leg
from garments import ramp
from meshops import clip, normals, smooth
from part import ZONES, Part, join, rigid, slab
from sdf import capsule, ellipsoid, subtract, surface, union


WRIST = (0.002, -0.014, 0.004), (0.036, 0.047, 0.026)  # hollow of a glove, in the frame of the hand


class Hand:
    """Left-hand frame: x toward the little finger, y toward the fingertips, z out of the palm."""

    def __init__(self, athlete):
        rest = athlete.hands["hand_l"]
        self.origin = athlete.joints["hand_l"]
        d, p = np.array(rest["direction"]), np.array(rest["palm"])
        self.axes = np.stack([np.cross(d, p), d, p])
        self.athlete = athlete

    def to_actor(self, q):
        return self.origin + q @ self.axes

    def leather(self, name, function, low, high, step, fingers, density):
        v, f = surface(function, low, high, step)
        v = smooth(v, f, 3)
        shown = self.to_actor(v)
        n = normals(shown, f)
        if ((shown - shown.mean(0)) * n).sum(1).mean() < 0:
            f = f[:, ::-1]
        names = list(self.athlete.joints)
        w = np.zeros((len(v), len(names)))
        bend, thumb = fingers(v)
        w[:, names.index("fingers_l")], w[:, names.index("thumb_l")] = bend, thumb
        w[:, names.index("hand_l")] = 1 - bend - thumb
        part = Part(name, shown, f, w, np.zeros((len(v), len(MORPHS), 3)), "glove", density=density)
        return part, v


def glove(athlete):
    hand = Hand(athlete)

    def shape(p):
        x, y, z = p[..., 0], p[..., 1], p[..., 2]
        # Four stalls fan out from the knuckles and curl toward the pocket.
        d = None
        for base, tip, r in (
            ((-0.036, 0.085, 0.004), (-0.030, 0.216, 0.072), 0.0205),
            ((-0.008, 0.090, 0.000), (0.012, 0.230, 0.070), 0.0215),
            ((0.022, 0.085, 0.002), (0.050, 0.216, 0.076), 0.0210),
            ((0.050, 0.070, 0.008), (0.080, 0.186, 0.086), 0.0205),
        ):
            base, tip = np.array(base), np.array(tip)
            knee = (base + tip) / 2 + [0, 0.004, -0.013]
            stall = np.minimum(capsule(p, base, knee, r * 1.12, r * 1.08), capsule(p, knee, tip, r * 1.08, r * 0.92))
            d = stall if d is None else union(d, stall, 0.006)
        back = ellipsoid(p, (0.004, 0.060, 0.012), (0.066, 0.072, 0.030))
        heel = capsule(p, (-0.030, 0.012, 0.030), (0.050, 0.018, 0.036), 0.023, 0.026)
        thumb = np.minimum(
            capsule(p, (-0.052, 0.030, 0.028), (-0.096, 0.092, 0.050), 0.0235, 0.021),
            capsule(p, (-0.096, 0.092, 0.050), (-0.112, 0.174, 0.092), 0.022, 0.0175),
        )
        d = union(union(d, back, 0.012), union(heel, thumb, 0.014), 0.012)
        d = subtract(d, ellipsoid(p, (-0.026, 0.098, 0.070), (0.056, 0.076, 0.052)), 0.010)
        # Trapeze web between thumb and index, a thin sheet that bows away from the ball.
        index_z, thumb_z = np.interp(y, [0.085, 0.154, 0.222], [0.006, 0.027, 0.072]), np.interp(y, [0.03, 0.092, 0.178], [0.028, 0.050, 0.092])
        across = np.clip((x + 0.108) / 0.074, 0, 1)
        web_z = thumb_z + (index_z - thumb_z) * across - 0.014 * np.sin(np.pi * across)
        web = np.maximum.reduce([np.abs(z - web_z) - 0.0055, x + 0.030, -0.114 - x, y - 0.184 - 0.42 * (x + 0.114), 0.060 - y])
        cuff = ellipsoid(p, (0.002, -0.002, 0.004), (0.050, 0.032, 0.041))
        wrist = ellipsoid(p, *WRIST)
        return subtract(union(union(d, cuff, 0.012), web, 0.005), wrist, 0.005)

    def fingers(v):
        curl = 0.5 * ramp(v[:, 1], 0.085, 0.15) * ramp(v[:, 0], -0.075, -0.035)
        thumb = 0.5 * ramp(-v[:, 0], 0.045, 0.085) * ramp(v[:, 1], 0.04, 0.12)
        return curl, thumb

    part, local = hand.leather("glove", shape, (-0.15, -0.03, -0.05), (0.13, 0.27, 0.13), 0.0042, fingers, 0.8)
    x, y = local[:, 0], local[:, 1]
    web = (x > -0.100) & (x < -0.050) & (y > 0.115) & (np.abs(part.n @ hand.axes[2]) > 0.5)
    part.z[web] = ZONES.index("lace")
    # The hollow for the wrist is its own dark, untextured patch: flattened with the back it would overlap it.
    part.split("lining", lambda p: ellipsoid((p - hand.origin) @ hand.axes.T, *WRIST) - 0.0025)
    part.patches = [(f"{label}flat" if label.startswith("all-") else label, mask) for label, mask in part.patches]
    for label, mask in part.patches:
        if label.endswith("flat"):
            part.z[np.unique(part.f[mask])] = ZONES.index("lining")
    return part.split("palm", lambda p: ((p - hand.origin) @ hand.axes[2]) - 0.026 - 0.24 * np.clip((p - hand.origin) @ hand.axes[1] - 0.08, 0, 1))


def mitt(athlete):
    hand = Hand(athlete)

    def shape(p):
        turn = np.linspace(0, 2 * np.pi, 21)[:-1]
        centre = np.array([-0.020, 0.105, 0.030])
        ring = np.stack([centre[0] + 0.098 * np.sin(turn), centre[1] + 0.112 * np.cos(turn), centre[2] + 0.016 * np.cos(turn) + 0.010], 1)
        d = None
        for a, b in zip(ring, np.roll(ring, -1, 0)):
            bead = capsule(p, a, b, 0.0265)
            d = bead if d is None else np.minimum(d, bead)
        d = union(d, ellipsoid(p, centre - [0, 0, 0.012], (0.100, 0.112, 0.024)), 0.014)
        d = subtract(d, ellipsoid(p, centre + [-0.004, 0.006, 0.048], (0.084, 0.096, 0.064)), 0.010)
        cuff = capsule(p, (-0.026, -0.004, 0.012), (0.026, -0.004, 0.012), 0.026)
        wrist = ellipsoid(p, (0, -0.020, 0.012), (0.034, 0.050, 0.020))
        return subtract(union(d, cuff, 0.016), wrist, 0.005)

    def fingers(v):
        return 0.4 * ramp(v[:, 1], 0.10, 0.18) * ramp(v[:, 0], -0.05, 0.0), 0.4 * ramp(-v[:, 0], 0.06, 0.10) * ramp(v[:, 1], 0.05, 0.12)

    part, _ = hand.leather("mitt", shape, (-0.17, -0.05, -0.05), (0.13, 0.27, 0.12), 0.0044, fingers, 0.8)
    return part.split("palm", lambda p: ((p - hand.origin) @ hand.axes[2]) - 0.034)


def webbing(v, f, n, w, m, width, behind, lines):
    """Flat straps over a surface, along lines in (x, y) on whichever side `behind` is positive."""
    q, near = np.stack([np.abs(v[:, 0]), v[:, 1]], 1), np.full(len(v), np.inf)
    for a, b in lines:
        a, along = np.array(a), np.subtract(b, a)
        t = np.clip((q - a) @ along / (along @ along), 0, 1)
        near = np.minimum(near, np.linalg.norm(q - a - t[:, None] * along, axis=1))
    v, f, n, w, m = clip(v, f, np.minimum(width / 2 - near, behind * 0.1), n, w, m)
    part = slab("strap", v + n * 0.007, f, w, m, 0.004, "strap")
    part.patches = [("flat", np.ones(len(part.f), bool))]
    return part


def chest_protector(athlete, work):
    v, f, w, m = garment(work, "jersey")
    v = smooth(v, f, 40)
    n = smooth(normals(v, f), f, 20)
    harness = [((0.135, 1.56), (0.022, 1.36)), ((0.022, 1.38), (0.022, 1.30)), ((0.022, 1.32), (0.165, 1.13))]
    straps = webbing(v, f, n, w, m, 0.030, 0.12 - n[:, 2], harness)
    x, y = np.abs(v[:, 0]), v[:, 1]
    half = np.interp(y, [1.06, 1.12, 1.25, 1.38, 1.46, 1.54], [0.075, 0.125, 0.150, 0.150, 0.175, 0.165])
    neck = np.linalg.norm(np.stack([v[:, 0], (y - 1.545) * 0.9], 1), axis=1) - 0.092
    value = np.minimum.reduce([half - x, y - 1.075, 1.56 - y, neck, (n[:, 2] - 0.02) * 0.2])
    v, f, n, w, m = clip(v, f, value, n, w, m)
    ribs = 0.0045 * np.abs(np.cos((v[:, 1] - 1.08) / 0.052 * np.pi)) ** 0.4
    ribs = np.where(np.abs(v[:, 0]) < 0.045, ribs, 0.0045 * np.abs(np.cos((v[:, 1] - 1.08 + 0.35 * (np.abs(v[:, 0]) - 0.045)) / 0.052 * np.pi)) ** 0.4)
    v = v + n * (0.020 + ribs)[:, None]
    return join("chest_protector", slab("chest_protector", v, f, w, m, 0.018, "pad", density=0.7), straps)


def shin_guard(athlete):
    v, f, w, m = left_leg(athlete, 0.10, 0.66)
    knee, ankle = athlete.joints["calf_l"], athlete.joints["foot_l"]
    n = smooth(normals(v, f), f, 8)
    v = smooth(v, f, 8)
    y = v[:, 1]
    calf = [((0, level), (0.4, level)) for level in (0.20, 0.31, 0.41)]
    straps = webbing(v, f, n, w, m, 0.022, 0.25 - n[:, 2], calf)
    facing = n[:, 2] - np.interp(y, [0.10, 0.2, 0.45, 0.66], [0.35, 0.0, 0.0, 0.25])
    v, f, n, w, m = clip(v, f, np.minimum.reduce([facing * 0.1, y - 0.125, knee[1] + 0.085 - y]), n, w, m)
    y = v[:, 1]
    cup = 0.010 * np.exp(-(((y - knee[1]) / 0.045) ** 2))
    steps = 0.004 * (np.abs(((y - ankle[1]) / 0.085) % 1 - 0.5) < 0.40)
    centre = 0.006 * np.exp(-(((v[:, 0] - np.interp(y, [ankle[1], knee[1]], [ankle[0], knee[0]])) / 0.018) ** 2))
    v = v + n * (0.016 + 0.014 * ramp(y, 0.40, 0.47) + cup + steps + centre)[:, None]
    # Plates ride with the shin; only the knee cup follows the joint.
    names = list(athlete.joints)
    follow = ramp(y, knee[1] - 0.02, knee[1] + 0.06)
    w = np.zeros_like(w)
    w[:, names.index("calf_l")], w[:, names.index("thigh_l")] = 1 - 0.6 * follow, 0.6 * follow
    return join("shin_guard", slab("shin_guard", v, f, w, m, 0.014, "guard", density=0.6), straps)


BAT_PROFILE = [
    # metres from the knob, radius (33.5 inch wooden bat)
    (0.0, 0.0), (0.0, 0.019), (0.004, 0.0245), (0.012, 0.0245), (0.020, 0.0165), (0.032, 0.0130),
    (0.10, 0.0122), (0.22, 0.0125), (0.34, 0.0150), (0.45, 0.0205), (0.55, 0.0270), (0.64, 0.0312),
    (0.72, 0.0328), (0.80, 0.0329), (0.838, 0.0322), (0.848, 0.0285), (0.850, 0.020), (0.846, 0.0),
]  # fmt: skip


def bat(athlete, sides=20):
    """Points up +y with the origin at the middle of the bottom hand's grip."""
    a = np.linspace(0, 2 * np.pi, sides, endpoint=False)
    rows = [np.stack([np.cos(a) * r, np.full(sides, y - 0.075), np.sin(a) * r], 1) for y, r in BAT_PROFILE]
    v = np.concatenate(rows)
    f = []
    for r in range(len(rows) - 1):
        for i in range(sides):
            p, q = r * sides + i, r * sides + (i + 1) % sides
            f += [[p, p + sides, q], [q, p + sides, q + sides]]
    f = np.array(f)
    solid = np.linalg.norm(np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]), axis=1) > 1e-9
    part = Part("bat", v, f[solid], *rigid(len(v), athlete, "hand_l", len(MORPHS)), "wood", density=0.8)
    return part.split("side", lambda p: p[:, 2])

