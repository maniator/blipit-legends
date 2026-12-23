"""Finger joints, and how each one bends to hold a bat, to hang loose and to make a fist.

The hands come from Rocketbox. `holds` lays the skin of every finger against a bat handle where the
motion library holds it, once for each of several angles between the handle and the hand, because
that angle changes all the way through a swing.
"""

import numpy as np

FINGERS = ("thumb", "index", "middle", "ring", "pinky")
HANDLE = 0.0128  # radius of a taped handle, metres
DEGREE = np.pi / 180
# How far the thumb's side of the handle lies toward the fingertips, in degrees from square.
LEANS = (-20, 0, 12, 30)
# The avatars have slim office fingers. In a batting glove, clenched, they are fuller than that.
# Their index finger is short as well, too short to come around a handle with the others.
SCALE = {"thumb": 1.08, "index": 1.22, "middle": 1.15, "ring": 1.15, "pinky": 1.15}
# Between the middles of two fingers that lie against each other around a handle.
APART = 0.0195
ORDER = {"index": 1.5, "middle": 0.5, "ring": -0.5, "pinky": -1.45}
# How far around the handle every fingertip should come, and how much that weighs.
ROUND = 240 * DEGREE
WRAP = 8
# Bends in degrees: knuckle, middle joint, last joint.
EASY = {"index": (25, 65, 34), "middle": (30, 75, 38), "ring": (30, 78, 38), "pinky": (25, 75, 38)}
LOOSE = {"index": (15, 28, 14), "middle": (21, 32, 16), "ring": (24, 36, 18), "pinky": (18, 36, 20)}
FIST = {"index": (68, 88, 48), "middle": (68, 90, 48), "ring": (66, 88, 46), "pinky": (62, 84, 44)}
# Metres from the first segment of a loose index finger to the tip of the thumb beside it.
THUMB_BESIDE = np.array([0, 0.016, 0.016])
# A ball's radius and its center in the hand, `BALL_RADIUS` and `BALL_IN_FINGERS` in the game.
BALL = 0.037
BALL_AT = (0.118, 0, 0.055)
# How each pitch is held, from photos of grips on Wikimedia Commons (`docs/broadcast/assets.md` of the
# repository has their addresses). `over`: metres that a finger lies to the thumb's side of the
# ball's center, and bends to stay close to. `tips`: where the end of a finger touches, seen from
# the center: x to the fingertips, y to the thumb, z away from the palm.
GRIPS = {
    # Two fingers over the top, a finger apart, and the thumb under them.
    "fastball": {
        "over": {"index": (0.019, (5, 20, 12)), "middle": (-0.009, (5, 20, 12)), "ring": (-0.022, (60, 30, 18)), "pinky": (-0.040, (60, 50, 30))},
        "tips": {"thumb": (-0.45, 0.25, 0.86)},
    },
    # Along the two strands where the seams come closest.
    "sinker": {
        "over": {"index": (0.013, (5, 20, 12)), "middle": (-0.009, (5, 20, 12)), "ring": (-0.028, (60, 32, 19)), "pinky": (-0.044, (60, 50, 30))},
        "tips": {"thumb": (-0.42, 0.18, 0.89)},
    },
    # A fastball's fingers, together and a little to the outside.
    "cutter": {
        "over": {"index": (0.004, (5, 21, 13)), "middle": (-0.0125, (5, 21, 13)), "ring": (-0.030, (61, 35, 21)), "pinky": (-0.045, (61, 52, 31))},
        "tips": {"thumb": (-0.40, 0.32, 0.86)},
    },
    # Side by side along one seam, with the thumb right across from them.
    "curveball": {
        "over": {"index": (0.007, (10, 36, 22)), "middle": (-0.0095, (10, 36, 22)), "ring": (-0.028, (62, 45, 27)), "pinky": (-0.044, (62, 58, 35))},
        "tips": {"thumb": (-0.25, 0.12, 0.96)},
    },
    # Side by side on the outer half, away from the thumb, which comes up the inside.
    "slider": {
        "over": {"index": (0.000, (6, 24, 14)), "middle": (-0.0165, (6, 24, 14)), "ring": (-0.034, (62, 42, 25)), "pinky": (-0.048, (62, 56, 34))},
        "tips": {"thumb": (-0.30, 0.55, 0.78)},
    },
    # A circle of thumb and first finger against the side, and the other three over the top.
    "changeup": {
        "over": {"middle": (0.010, (6, 24, 14)), "ring": (-0.009, (6, 24, 14)), "pinky": (-0.028, (15, 30, 18))},
        "tips": {"index": (-0.18, 0.93, 0.32), "thumb": (-0.55, 0.76, 0.35)},
    },
    # Jammed between two fingers spread wide.
    "splitter": {
        "over": {"index": (0.027, (12, 20, 12)), "middle": (-0.022, (12, 20, 12)), "ring": (-0.038, (60, 35, 21)), "pinky": (-0.050, (60, 52, 31))},
        "tips": {"thumb": (-0.40, 0.10, 0.91)},
    },
}
# The avatars stand with their fingers spread. Off the bat they come together: degrees sideways at
# the knuckle, toward the thumb, and degrees that the curled finger leans that way.
GATHER = {"index": (-10, 0), "middle": (-4, 0), "ring": (3, 2), "pinky": (8, 9)}


def frame(x, y):
    x = x / np.linalg.norm(x)
    y = y - x * (x @ y)
    y /= np.linalg.norm(y)
    return np.stack([x, y, np.cross(x, y)], 1)


def spin(axis, angle):
    a = np.asarray(axis, float) / np.linalg.norm(axis)
    k = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
    return np.eye(3) + np.sin(angle) * k + (1 - np.cos(angle)) * k @ k


def quaternion(r):
    from scipy.spatial.transform import Rotation

    return Rotation.from_matrix(r).as_quat(canonical=True).tolist()


def finger_bones(path, joints):
    """[(name, parent, position, driver)] for both hands of an avatar."""
    from rocketbox import load

    raw = load(path)
    at = lambda bone: raw["heads"][raw["bones"].index(f"Bip01 L {bone}")]  # noqa: E731
    knuckles = np.mean([at(f"Finger{k}") for k in (1, 2, 3, 4)], 0)
    own = frame(knuckles - at("Hand"), at("Finger0") - at("Hand"))
    wrist = joints["hand_l"]
    ours = frame(joints["fingers_l"] - wrist, joints["thumb_l"] - wrist)
    out = []
    for s, flip in (("l", 1), ("r", -1)):
        for i, name in enumerate(FINGERS):
            for k, joint in enumerate(("", "1", "2")):
                position = (wrist + ours @ ((at(f"Finger{i}{joint}") - at("Hand")) @ own)) * [flip, 1, 1]
                parent = f"hand_{s}" if k == 0 else f"{name}_{k}_{s}"
                driver = f"{'thumb' if name == 'thumb' else 'fingers'}_{s}"
                out.append((f"{name}_{k + 1}_{s}", parent, position, driver))
    return out


class Hand:
    """The left hand: x runs to the knuckles, y to the thumb and z out of the palm."""

    def __init__(self, part, names, positions, joints, rest):
        direction, palm = np.array(rest["direction"]), np.array(rest["palm"])
        self.wrist = joints["hand_l"]
        thumbward = np.cross(palm, direction)
        self.axes = frame(direction, thumbward * np.sign(thumbward @ (joints["thumb_l"] - self.wrist)))
        # A mirrored frame would turn every joint backward.
        assert self.axes[:, 2] @ palm > 0.99
        self.grip = self.local(np.array(rest["grip"]))
        self.points, self.flesh = {}, {}
        v = self.local(part.v)
        for name in FINGERS:
            at = [self.local(np.array(positions[f"{name}_{k}_l"])) for k in (1, 2, 3)]
            weight = [part.w[:, names.index(f"{name}_{k}_l")] for k in (1, 2, 3)]
            self.flesh[name] = [v[weight[k] > 0.7] - at[k] for k in range(3)]
            ahead = (at[2] - at[1]) / np.linalg.norm(at[2] - at[1])
            self.points[name] = [*at, at[2] + ahead * (self.flesh[name][2] @ ahead).max()]

    def local(self, p):
        return (p - self.wrist) @ self.axes

    def turns(self, name, x):
        """Rotation of each joint in turn, from its bends."""
        p = self.points[name]
        if name == "thumb":
            fold = np.cross(p[1] - p[0], p[2] - p[1])
            return [spin([1, 0, 0], x[0]) @ spin([0, 1, 0], x[1]) @ spin([0, 0, 1], x[2]), spin(fold, x[3]), spin(fold, x[4])]
        axis = np.cross(p[1] - p[0], [0, 0, 1.0])
        lean = spin([1, 0, 0], -x[4]) if len(x) > 4 else np.eye(3)
        return [lean @ spin([0, 0, 1], x[3]) @ spin(axis, x[0]), spin(axis, x[1]), spin(axis, x[2])]

    def bend(self, name, x):
        """The joints and tip, and the skin of each segment, after bending."""
        p, r, at = self.points[name], np.eye(3) * SCALE[name], self.points[name][0]
        joints, skin = [at], []
        for k, turn in enumerate(self.turns(name, x)):
            r = r @ turn
            skin.append(self.flesh[name][k] @ r.T + at)
            at = at + r @ (p[k + 1] - p[k])
            joints.append(at)
        return np.array(joints), skin

    def world(self, turns):
        return [quaternion(self.axes @ r @ self.axes.T) for r in turns]


def bends(x):
    return np.array([*x[:3], x[3] if len(x) > 3 else 0]) * DEGREE


def hold(hand, lean, before):
    """Bends that close the hand around a handle, close to those for another lean where possible."""
    from scipy.optimize import least_squares

    along = np.array([np.sin(lean * DEGREE), np.cos(lean * DEGREE), 0])
    off = lambda p: (p - hand.grip) - np.outer((p - hand.grip) @ along, along)  # noqa: E731
    gap = lambda p: np.sort(np.linalg.norm(off(p), axis=1) - HANDLE)[:4].mean()  # noqa: E731
    middle = (hand.points["middle"][0] + hand.points["ring"][0]) / 2
    out = {}
    for name in FINGERS[1:]:
        row = (middle - hand.grip) @ along + APART * ORDER[name]
        easy = np.array(EASY[name]) * DEGREE

        def miss(x, name=name, row=row, easy=easy):
            joints, skin = hand.bend(name, x)
            gaps = np.array([gap(s) for s in skin])
            # The first segment may press into the handle: palm and handle hide that from every side.
            firm = np.where(gaps < 0, [500, 2500, 2500], [350, 700, 700])
            tip = off(joints[3:])[0]
            # How far the tip has come around the handle, from where the handle meets the palm.
            around = np.arctan2(tip @ np.cross(along, [0, 0, 1]), -tip[2]) % (2 * np.pi)
            aside = ((joints[1:] - hand.grip) @ along - row) * 60
            near = 7 * (x - before[name]) if before else [0]
            return np.r_[gaps * firm, WRAP * min(0, around - ROUND), 2 * (x[:3] - easy), 5 * (x[2] - 0.5 * x[1]), 4 * x[3], aside, near]

        limits = ([0, 0, 0, -0.35], [80 * DEGREE, 105 * DEGREE, 62 * DEGREE, 0.35])
        starts = [bends(s) for s in ((5, 30, 20), (15, 60, 35), (25, 50, 30), (40, 60, 40), (5, 90, 40))]
        out[name] = min((least_squares(miss, s, bounds=limits) for s in starts), key=lambda r: r.cost).x
        print(f"{lean:4} {name:7}", (out[name] / DEGREE).round(), "gap mm", [round(float(gap(s)) * 1000, 1) for s in hand.bend(name, out[name])[1]])

    fingers = [hand.bend(name, out[name])[0] for name in FINGERS[1:4]]

    # Where the handle leans away from the fingertips, the tip has room on the wood next to the first finger.
    beyond = np.clip((hand.points["thumb"][1] - hand.grip) @ along, 0.030, 0.050)

    def miss_thumb(x):
        joints, skin = hand.bend("thumb", x)
        overlap = []
        steps = np.linspace(0, 1, 5)[:, None]
        for k in (1, 2):
            own = joints[k] + (joints[k + 1] - joints[k]) * steps
            for finger in fingers:
                for a, b in zip(finger[:-1], finger[1:]):
                    space = np.linalg.norm((a + (b - a) * steps)[:, None] - own[None], axis=2).min()
                    overlap.append(min(0, space - 0.0165) * 2500)
        gaps = np.array([gap(s) for s in skin[1:]])
        tip = off(joints[3:])[0]
        over = tip / np.linalg.norm(tip) - [0.1, 0, 0.99]  # over the top, toward the fingertips
        near = 6 * (x - before["thumb"]) if before else [0]
        return np.r_[
            gaps * np.where(gaps < 0, 3000, [350, 500]), overlap, over * 4, ((joints[3] - hand.grip) @ along - beyond) * 300,
            1.5 * x[:3], 6 * (x[3] - 0.45), 6 * (x[4] - 0.8), near,
        ]  # fmt: skip

    limits = ([-1.2] * 3 + [0, 0.25], [1.2] * 3 + [1.0, 1.3])
    starts = ([0, 0.3, 0, 0.3, 0.5], [0, -0.3, 0, 0.3, 0.5], [0.3, 0, 0.3, 0.3, 0.5], [-0.3, 0, -0.3, 0.3, 0.5], [0, -0.6, 0, 0.3, 0.5])
    out["thumb"] = min((least_squares(miss_thumb, s, bounds=limits) for s in starts), key=lambda r: r.cost).x
    print(f"{lean:4} thumb  ", (out["thumb"] / DEGREE).round())
    return out


def hold_ball(hand, center, held):
    """Bends that lay some fingers over a ball or along its side, and the ends of others where `held` says."""
    from scipy.optimize import least_squares

    steps = np.linspace(0, 1, 7)[:, None]
    # Points along the last two segments of a finger, and how near two fingers come there.
    ahead = lambda j: np.concatenate([j[k] + (j[k + 1] - j[k]) * steps for k in (1, 2)])  # noqa: E731
    apart = lambda a, b: np.linalg.norm(ahead(a)[:, None] - ahead(b)[None], axis=2).min()  # noqa: E731
    beside = None
    gap = lambda p: np.sort(np.linalg.norm(p - center, axis=1) - BALL)[:4].mean()  # noqa: E731
    out = {}
    for name, (row, rest) in held["over"].items():
        easy = np.array(rest) * DEGREE

        def miss(x, name=name, row=row, easy=easy, beside=beside):
            joints, skin = hand.bend(name, x)
            gaps = np.array([gap(s) for s in skin])
            aside = (joints[2:, 1] - center[1] - row) * 500
            space = apart(joints, beside) if beside is not None else 1
            return np.r_[np.where(gaps < 0, gaps * 3000, gaps * [50, 300, 900]), min(0, space - 0.016) * 3000, aside, 5 * (x[:3] - easy), 3 * x[3:], 15 * (x[2] - 0.6 * x[1])]

        # Fingers along its side leave the top to the others.
        tucked = rest[0] > 45
        limits = ([*(0.6 * easy if tucked else [0, 0, 0]), -0.5, -0.5], [80 * DEGREE, 105 * DEGREE, 62 * DEGREE, 0.5, 0.5])
        starts = [bends(b) for b in ((5, 10, 6), (15, 35, 20), (30, 45, 25), (5, 60, 35))]
        out[name] = min((least_squares(miss, [*np.clip(b[:3], limits[0][:3], limits[1][:3]) + 0.01, 0, 0], bounds=limits) for b in starts), key=lambda r: r.cost).x
        beside = hand.bend(name, out[name])[0] if name != "index" else None

    if "index" in held["tips"]:
        across = hand.bend("middle", out["middle"])[0]

        def miss_index(x):
            joints, skin = hand.bend("index", x)
            gaps = np.array([gap(s) for s in skin])
            tip = (joints[3] - center) / np.linalg.norm(joints[3] - center)
            return np.r_[gaps * np.where(gaps < 0, 3000, [0, 100, 900]), (tip - held["tips"]["index"]) * 20, min(0, apart(joints, across) - 0.016) * 3000, 2 * x[3:], 4 * (x[2] - 0.6 * x[1])]

        limits = ([0, 0, 0, -0.6, -0.6], [80 * DEGREE, 105 * DEGREE, 62 * DEGREE, 0.6, 0.6])
        starts = [np.r_[np.array(b) * DEGREE, 0.2, 0.2] for b in ((40, 60, 35), (55, 80, 45), (25, 80, 45))]
        out["index"] = min((least_squares(miss_index, s, bounds=limits) for s in starts), key=lambda r: r.cost).x

    first = hand.bend("index", out["index"])[0]

    def miss_thumb(x):
        joints, skin = hand.bend("thumb", x)
        gaps = np.array([gap(s) for s in skin])
        tip = (joints[3] - center) / np.linalg.norm(joints[3] - center)
        return np.r_[gaps * np.where(gaps < 0, 3000, [0, 100, 900]), (tip - held["tips"]["thumb"]) * (20 if "index" in held["tips"] else 6), min(0, apart(joints, first) - 0.016) * 3000, 1.5 * x[:3], x[3] - 0.2, x[4] - 0.3]

    limits = ([-1.2] * 3 + [-0.15, -0.1], [1.2] * 3 + [1.0, 1.3])
    starts = ([0, 0.3, 0, 0.3, 0.5], [0, -0.3, 0, 0.3, 0.5], [0.3, 0, 0.3, 0.3, 0.5], [-0.3, 0, -0.3, 0.3, 0.5], [0, -0.6, 0, 0.3, 0.5])
    out["thumb"] = min((least_squares(miss_thumb, s, bounds=limits) for s in starts), key=lambda r: r.cost).x
    for name in FINGERS:
        print(f"ball {name:7}", (out[name] / DEGREE).round(), "gap mm", [round(float(gap(s)) * 1000, 1) for s in hand.bend(name, out[name])[1]])
    return out


def hang_thumb(hand):
    """Bends that lay the thumb of a loose hand along the first finger, or it stands off like a claw."""
    from scipy.optimize import least_squares

    index = hand.bend("index", bends((*LOOSE["index"], *GATHER["index"])))[0]
    beside = (index[0] + index[1] * 2) / 3 + THUMB_BESIDE

    def miss(x):
        joints, _ = hand.bend("thumb", x)
        return np.r_[(joints[3] - beside) * 150, 1.5 * x[:3], 2 * (x[3] - 0.25), 2 * (x[4] - 0.3)]

    x = least_squares(miss, [0, 0, 0, 0.25, 0.3], bounds=([-1.2] * 3 + [0, 0], [1.2] * 3 + [0.8, 0.8])).x
    print("loose thumb", (x / DEGREE).round(), "tip mm", (hand.bend("thumb", x)[0] * 1000).round().tolist())
    return x


def holds(hand):
    """For every finger bone: how it is turned when loose, in a fist, and on a handle at each of `LEANS`."""
    square = hold(hand, 0, None)
    held = [square if lean == 0 else hold(hand, lean, square) for lean in LEANS]
    span = [np.concatenate(hand.bend(n, held[LEANS.index(12)][n])[1])[:, 1] for n in FINGERS[1:]]
    print("fist, little finger to index, mm", round(min(s.min() for s in span) * 1000), round(max(s.max() for s in span) * 1000))
    thumb = square["thumb"]
    balls = {}
    for pitch, held_so in GRIPS.items():
        print(pitch)
        balls[pitch] = hold_ball(hand, np.array(BALL_AT), held_so)
    shapes = {name: (bends((*LOOSE[name], *GATHER[name])), bends((*FIST[name], *GATHER[name]))) for name in FINGERS[1:]}
    shapes["thumb"] = (hang_thumb(hand), thumb)
    out = {}
    for name in FINGERS:
        poses = [*shapes[name], *(h[name] for h in held), *(b[name] for b in balls.values())]
        turned = [hand.world(hand.turns(name, x)) for x in poses]
        for s, flip in (("l", 1), ("r", -1)):
            for k in range(3):
                quats = [[round(c, 4) for c in (q[0], q[1] * flip, q[2] * flip, q[3])] for q in (t[k] for t in turned)]
                scale = {"scale": SCALE[name]} if k == 0 else {}
                out[f"{name}_{k + 1}_{s}"] = {**scale, "loose": quats[0], "fist": quats[1], "held": quats[2 : 2 + len(held)], "ball": dict(zip(balls, quats[2 + len(held) :]))}
    return out
