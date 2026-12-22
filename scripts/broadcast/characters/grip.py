"""Finger joints, and how each one bends to close a hand around a bat handle.

The hands come from Rocketbox. `solve` finds joint angles that lay every finger segment against a
cylinder where the motion library holds the bat, within the range real fingers have.
"""

import numpy as np

FINGERS = ("thumb", "index", "middle", "ring", "pinky")
HANDLE = 0.0128  # radius of a taped handle, metres
DEGREE = np.pi / 180
# Half thickness of the flesh at the middle of each segment.
FLESH = {"index": (0.0095, 0.0080, 0.0072), "middle": (0.0095, 0.0080, 0.0072), "ring": (0.0095, 0.0080, 0.0072), "pinky": (0.0085, 0.0070, 0.0062)}
RELAXED = np.array([62, 78, 48]) * DEGREE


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
    from mathutils import Matrix

    q = Matrix(r.tolist()).to_quaternion()
    return [q.x, q.y, q.z, q.w]


def chain(points, turns):
    """Joints and tip of a finger after bending joint k by turns[k]."""
    r, at, out = np.eye(3), points[0], [points[0]]
    for k in range(3):
        r = r @ turns[k]
        at = at + r @ (points[k + 1] - points[k])
        out.append(at)
    return np.array(out)


def solve(fingers, centre, handle):
    """Turns per joint. x runs to the knuckles, y to the thumb and z out of the palm."""
    from scipy.optimize import least_squares

    handle = handle / np.linalg.norm(handle)
    gap = lambda p: np.linalg.norm((p - centre) - np.outer((p - centre) @ handle, handle), axis=1) - HANDLE  # noqa: E731
    out = {}
    for name in FINGERS[1:]:
        points = fingers[name]
        d = points[1] - points[0]
        axis = np.cross(d, [0, 0, 1.0])
        flesh = np.array(FLESH[name])

        def turns(x, axis=axis):
            return [spin([0, 0, 1], x[3]) @ spin(axis, x[0]), spin(axis, x[1]), spin(axis, x[2])]

        def miss(x, points=points, flesh=flesh):
            p = chain(points, turns(x))
            middle = np.array([p[0] * 0.45 + p[1] * 0.55, (p[1] + p[2]) / 2, p[2] * 0.45 + p[3] * 0.55])
            return np.r_[(gap(middle) - flesh) * 1000, 2.2 * (x[:3] - RELAXED), 6 * x[3]]

        x = least_squares(miss, [*RELAXED, 0], bounds=([0, 0, 0, -0.12], [92 * DEGREE, 108 * DEGREE, 72 * DEGREE, 0.12])).x
        out[name] = turns(x)
        print(f"{name:7}", (x[:3] / DEGREE).round(), "gap mm", (gap(chain(points, out[name])[1:]) * 1000).round(1))

    points = fingers["thumb"]
    fold = np.cross(points[1] - points[0], points[2] - points[1])

    def thumb(x):
        return [spin([1, 0, 0], x[0]) @ spin([0, 1, 0], x[1]) @ spin([0, 0, 1], x[2]), spin(fold, x[3]), spin(fold, x[4])]

    def miss(x):
        p = chain(points, thumb(x))
        d = p[3] - centre
        out_from = d - handle * (d @ handle)
        want = np.array([0.15, 0, 1.0]) / np.hypot(0.15, 1)  # over the top, meeting the fingertips
        middle = np.array([(p[1] + p[2]) / 2, (p[2] + p[3]) / 2, p[3]])
        return np.r_[
            (gap(middle) - [0.0125, 0.0105, 0.0100]) * 900, (d @ handle - 0.036) * 250,
            (out_from / np.linalg.norm(out_from) - want) * 4, 0.8 * x[:3], 0.5 * (x[3] - 10 * DEGREE), 0.5 * (x[4] - 25 * DEGREE),
        ]  # fmt: skip

    limits = ([-1.1, -1.1, -1.1, -10 * DEGREE, -5 * DEGREE], [1.1, 1.1, 1.1, 60 * DEGREE, 75 * DEGREE])
    best = min((least_squares(miss, [0, 0.3 * s, 0, 0.2, 0.4], bounds=limits) for s in (1, -1)), key=lambda r: r.cost)
    out["thumb"] = thumb(best.x)
    print("thumb  ", (best.x / DEGREE).round(), "gap mm", (gap(chain(points, out["thumb"])[1:]) * 1000).round(1))
    return out


def finger_bones(path, joints, hands):
    """[(name, parent, position, driver, closed quaternion)] for both hands of an avatar."""
    from rocketbox import load

    raw = load(path)
    at = lambda bone: raw["heads"][raw["bones"].index(f"Bip01 L {bone}")]  # noqa: E731
    knuckles = np.mean([at(f"Finger{k}") for k in (1, 2, 3, 4)], 0)
    own = frame(knuckles - at("Hand"), at("Finger0") - at("Hand"))
    local = lambda p: (p - at("Hand")) @ own  # noqa: E731
    fingers = {}
    for k, name in enumerate(FINGERS):
        points = [local(at(f"Finger{k}{j}")) for j in ("", "1", "2")]
        weight = raw["w"][:, raw["bones"].index(f"Bip01 L Finger{k}2")]
        axis = points[2] - points[1]
        axis = axis / np.linalg.norm(axis)
        reach = ((local(raw["v"][weight > 0.6]) - points[2]) @ axis).max()
        fingers[name] = [*points, points[2] + axis * reach * 0.93]
    wrist, hand = joints["hand_l"], hands["hand_l"]
    ours = frame(joints["fingers_l"] - wrist, joints["thumb_l"] - wrist)
    # Bats rarely cross square to the hand; most of the swing leans a little toward the heel.
    handle = np.cross(hand["palm"], hand["direction"]) @ ours + [-0.10, 0, 0]
    closed = solve(fingers, (np.array(hand["grip"]) - wrist) @ ours, handle)
    out = []
    for s, flip in (("l", 1), ("r", -1)):
        for name in FINGERS:
            for k in range(3):
                q = quaternion(ours @ closed[name][k] @ ours.T)
                position = (wrist + ours @ fingers[name][k]) * [flip, 1, 1]
                parent = f"hand_{s}" if k == 0 else f"{name}_{k}_{s}"
                driver = f"{'thumb' if name == 'thumb' else 'fingers'}_{s}"
                out.append((f"{name}_{k + 1}_{s}", parent, position, driver, [q[0], q[1] * flip, q[2] * flip, q[3]]))
    return out
