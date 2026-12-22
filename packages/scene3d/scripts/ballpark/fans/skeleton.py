"""Reduced spectator skeleton, skin weights and the solver that turns pose goals into matrices."""

import numpy as np

BONES = [
    "pelvis", "spine_01", "spine_02", "spine_03", "neck_01", "head",
    "clavicle_l", "upperarm_l", "lowerarm_l", "hand_l",
    "clavicle_r", "upperarm_r", "lowerarm_r", "hand_r",
    "thigh_l", "calf_l", "foot_l", "thigh_r", "calf_r", "foot_r",
    "fingers_l", "tips_l", "thumb_l", "fingers_r", "tips_r", "thumb_r",
]  # fmt: skip
INDEX = {name: i for i, name in enumerate(BONES)}


def unit(v):
    v = np.asarray(v, float)
    return v / max(1e-9, np.linalg.norm(v))


def frame(direction, hint):
    """Right-handed basis whose first axis is `direction` and whose second leans to `hint`."""
    x = unit(direction)
    y = unit(np.asarray(hint) - x * np.dot(hint, x))
    return np.stack([x, y, np.cross(x, y)], axis=1)


def euler(pitch=0, yaw=0, roll=0):
    """Degrees. Pitch leans forward (+z), yaw turns to the left (+x), roll tips to the right."""
    a, b, c = np.radians([pitch, yaw, roll])
    rx = np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]])
    ry = np.array([[np.cos(b), 0, np.sin(b)], [0, 1, 0], [-np.sin(b), 0, np.cos(b)]])
    rz = np.array([[np.cos(c), -np.sin(c), 0], [np.sin(c), np.cos(c), 0], [0, 0, 1]])
    return ry @ rx @ rz


def about(axis, degrees):
    """Turn around an axis, by the right-hand rule."""
    x, y, z = unit(axis)
    a, k = np.radians(degrees), np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]])
    return np.eye(3) + np.sin(a) * k + (1 - np.cos(a)) * k @ k


def two_bone(root, target, upper, lower, pole):
    """Middle joint and end of a two-bone chain, bending toward `pole`."""
    line = target - root
    reach = np.clip(np.linalg.norm(line), abs(upper - lower) * 1.05, (upper + lower) * 0.985)
    along = unit(line)
    a = (upper**2 - lower**2 + reach**2) / (2 * reach)
    h = np.sqrt(max(0, upper**2 - a**2))
    bend = unit(np.asarray(pole) - along * np.dot(pole, along))
    return root + along * a + bend * h, root + along * reach


RELAXED = (12, 16, 6)
"""How far fingers bend at the knuckles and in the middle, and the thumb towards the palm, in degrees."""


class Hand:
    """One hand at rest: which way it points, and the points on it that touch things."""

    def __init__(self, joints, side, surface=None):
        end = "_" + side
        self.wrist = joints["hand" + end]
        self.along = unit(joints["middle_01" + end] - self.wrist)
        across = joints["index_01" + end] - joints["pinky_01" + end]
        self.thumbward = unit(across - self.along * (across @ self.along))
        # Out of the palm. The two hands mirror each other, so the order of the product does too.
        self.palm = np.cross(self.thumbward, self.along) * (1 if side == "r" else -1)
        self.length = np.linalg.norm(joints["middle_01" + end] - self.wrist)
        depth = 0.016
        if surface is not None:
            points, weights = surface
            d = points[weights[:, INDEX["hand" + end]] > 0.6] - self.wrist
            u, v = d @ self.along / self.length, d @ self.thumbward
            middle = (np.abs(u - 0.75) < 0.25) & (np.abs(v) < 0.02)
            depth = np.percentile((d @ self.palm)[middle], 92)
        size = self.length / 0.095
        at = lambda u, v, n: self.wrist + self.along * u * self.length + self.thumbward * v * size + self.palm * n
        self.points = {
            "palm": at(0.75, 0, depth),
            "edge": at(0.6, -0.042, 0.012 * size),
            "grip": at(1, 0, 0.045 * size),
        }

    def curl(self, bone, amounts):
        """Turn of a finger bone in the rest pose."""
        hinge = np.cross(self.along, self.palm)
        knuckle, middle, thumb = amounts
        if bone == "fingers":
            return about(hinge, knuckle)
        if bone == "tips":
            return about(hinge, knuckle + middle)
        inward = np.cross(self.thumbward, self.palm)
        return about(inward, thumb) @ about(np.cross(self.thumbward, self.along), max(0, 12 - thumb))


class Solver:
    """Places one body's joints for a pose and returns rest-to-pose matrices per bone."""

    def __init__(self, rest, skin=None):
        self.rest = rest
        length = lambda a, b: np.linalg.norm(rest[a] - rest[b])
        self.arm = (length("upperarm_l", "lowerarm_l"), length("lowerarm_l", "hand_l"))
        self.leg = (length("thigh_l", "calf_l"), length("calf_l", "foot_l"))
        self.ankle = rest["foot_l"][1] - self.floor()
        self.hands = {side: Hand(rest, side, skin) for side in "lr"}
        self.legs = {}
        if skin is not None:
            points, weights = skin
            back = weights[:, [INDEX[b] for b in ("pelvis", "spine_01", "spine_02", "spine_03")]].sum(1) > 0.99
            self.back = points[back], weights[back]
            for side in "lr":
                on = weights[:, INDEX["thigh_" + side]] > 0.3
                self.legs[side] = points[on], weights[on]

    def floor(self):
        return self.rest["ball_l"][1] - 0.022

    def into_chair(self, pose, line):
        """How far the back of this pose goes through the back of a chair, in metres."""
        matrices = self.place(pose)[0]
        points, weights = self.back
        posed = np.einsum("vb,bij,vj->vi", weights, matrices, np.c_[points, np.ones(len(points))])
        heights, depths = np.array(line).T
        inside = (posed[:, 1] > heights[0]) & (posed[:, 1] < heights[-1])
        return (np.interp(posed[inside, 1], heights, depths) - posed[inside, 2]).max()

    def on_thigh(self, side, share, inward, rot, at):
        """The top of a posed thigh, `share` of the way to the knee, and the way out of it."""
        points, weights = self.legs[side]
        share_of = weights / weights.sum(1, keepdims=True)
        posed = np.zeros_like(points)
        for bone in ("pelvis", "thigh_" + side, "calf_" + side):
            moved = (points - self.rest[bone]) @ rot[bone].T + at[bone]
            posed += share_of[:, [INDEX[bone]]] * moved
        kept = share_of[:, [INDEX[b] for b in ("pelvis", "thigh_" + side, "calf_" + side)]].sum(1)
        posed = posed[kept > 0.99]
        hip, knee = at["thigh_" + side], at["calf_" + side]
        line = unit(knee - hip)
        up = unit(np.array([0, 1.0, 0]) - line * line[1])
        across = np.cross(up, line) * (-1 if side == "l" else 1)
        middle = hip + (knee - hip) * share + across * inward
        d = posed - middle
        near = (np.abs(d @ line) < 0.05) & (np.abs(d @ across) < 0.035)
        height = np.percentile((d @ up)[near], 90) if near.any() else 0.07
        return middle + up * height, up, line, across

    def place(self, pose):
        rest, rot, at = self.rest, {}, {}
        rot["pelvis"] = euler(*pose["pelvis"])
        at["pelvis"] = np.asarray(pose["root"], float)

        def child(bone, parent):
            at[bone] = at[parent] + rot[parent] @ (rest[bone] - rest[parent])

        chest = np.array(pose["chest"], float)
        for i, bone in enumerate(["spine_01", "spine_02", "spine_03"]):
            child(bone, BONES[i])
            rot[bone] = rot["pelvis"] @ euler(*(chest * (i + 1) / 3))
        child("neck_01", "spine_03")
        head = euler(*pose["head"])
        rot["neck_01"] = rot["spine_03"] @ euler(*(np.array(pose["head"], float) * 0.4))
        child("head", "neck_01")
        rot["head"] = rot["spine_03"] @ head
        for side, sign in (("l", 1), ("r", -1)):
            self._leg(pose, side, sign, rot, at, child)
            self._arm(pose, side, sign, rot, at, child)
        return self._matrices(rot, at), at, rot

    def _arm(self, pose, side, sign, rot, at, child):
        rest = self.rest
        spec = pose["arm_" + side]
        hand = self.hands[side]
        collar, shoulder, elbow, wrist = (
            b + side for b in ("clavicle_", "upperarm_", "lowerarm_", "hand_")
        )
        child(collar, "spine_03")
        shrug = spec.get("shrug", 0)
        rot[collar] = rot["spine_03"] @ euler(roll=sign * shrug)
        child(shoulder, collar)
        mirror = np.array([sign, 1, 1])
        size = sum(self.arm) / 0.52
        offset = np.array(spec.get("offset", (0, 0, 0)), float) * mirror
        turned = rot["spine_03"]
        if spec["to"] == "thigh":
            spot, up, line, across = self.on_thigh(side, spec["share"], spec.get("inward", 0) * size, rot, at)
            # Fingers lie along the leg, turned `toe_in` degrees to the middle, and the palm on it.
            angle = np.radians(spec.get("toe_in", 10))
            along = line * np.cos(angle) + across * np.sin(angle)
            faces = -up
            if "palm" in spec:
                faces = np.array(spec["palm"], float) * mirror
            target = spot + up * spec.get("above", 0)
        else:
            anchor, basis = self._anchor(spec["to"], side, rot, at)
            scale = 1 if spec.get("metres") else sum(self.arm)
            target = anchor + basis @ (offset * scale)
            if spec.get("level"):
                turned = np.eye(3)
            along = turned @ (np.array(spec["fingers"], float) * mirror)
            faces = turned @ (np.array(spec["palm"], float) * mirror)
        rot[wrist] = frame(along, faces) @ frame(hand.along, hand.palm).T
        if "touch" in spec:
            target = target - rot[wrist] @ (hand.points[spec["touch"]] - hand.wrist)
        pole = rot["spine_03"] @ (np.array(spec.get("pole", (0.7, -1, -0.5)), float) * mirror)
        at[elbow], at[wrist] = two_bone(at[shoulder], target, *self.arm, pole)
        up0, low0 = rest[elbow] - rest[shoulder], rest[wrist] - rest[elbow]
        up1, low1 = at[elbow] - at[shoulder], at[wrist] - at[elbow]
        hinge0, hinge1 = np.cross(up0, low0), np.cross(up1, low1)
        rot[shoulder] = frame(up1, hinge1) @ frame(up0, hinge0).T
        rot[elbow] = frame(low1, hinge1) @ frame(low0, hinge0).T
        for bone in ("fingers", "tips", "thumb"):
            parent = "fingers_" + side if bone == "tips" else wrist
            child(f"{bone}_{side}", parent)
            rot[f"{bone}_{side}"] = rot[wrist] @ hand.curl(bone, spec.get("curl", RELAXED))

    def _anchor(self, name, side, rot, at):
        if name == "mouth":
            return at["head"] + rot["head"] @ (self.face - self.rest["head"]), rot["head"]
        if name == "crown":
            return at["head"] + rot["head"] @ (self.crown - self.rest["head"]), rot["head"]
        if name == "seat":
            return np.zeros(3), np.eye(3)
        if name == "chest":
            mid = at["spine_03"] + rot["spine_03"] @ (self.sternum - self.rest["spine_03"])
            return mid, rot["spine_03"]
        if name == "shoulder":
            return at["upperarm_" + side], rot["spine_03"]
        return at["pelvis"], np.eye(3)

    def _leg(self, pose, side, sign, rot, at, child):
        rest = self.rest
        spec = pose["leg_" + side]
        hip, knee, ankle = (b + side for b in ("thigh_", "calf_", "foot_"))
        child(hip, "pelvis")
        foot = np.array(spec["foot"], float) * [sign, 1, 1]
        pole = np.array(spec.get("pole", (0.15, 0.2, 1)), float) * [sign, 1, 1]
        at[knee], at[ankle] = two_bone(at[hip], foot, *self.leg, pole)
        side_axis = np.array([1.0, 0, 0])
        up1, low1 = at[knee] - at[hip], at[ankle] - at[knee]
        hinge = np.cross(up1, low1)
        for bone, a, b, now in ((hip, hip, knee, up1), (knee, knee, ankle, low1)):
            rot[bone] = frame(now, hinge) @ frame(rest[b] - rest[a], side_axis).T
        rot[ankle] = euler(spec.get("pitch", 0), sign * spec.get("turn", 12), 0)

    def _matrices(self, rot, at):
        out = np.zeros((len(BONES), 3, 4))
        for i, bone in enumerate(BONES):
            out[i, :, :3] = rot[bone]
            out[i, :, 3] = at[bone] - rot[bone] @ self.rest[bone]
        return out


def along(points, joints, side, chain):
    """Fraction of the way down a limb, measured along its bones."""
    pts = [joints[b + side] for b in chain]
    lengths = [np.linalg.norm(b - a) for a, b in zip(pts, pts[1:])]
    total, start = sum(lengths), 0.0
    best, out = np.full(len(points), 1e9), np.zeros(len(points))
    for a, b, length in zip(pts, pts[1:], lengths):
        t = np.clip((points - a) @ (b - a) / length**2, 0, 1)
        gap = np.linalg.norm(points - (a + t[:, None] * (b - a)), axis=1)
        closer = gap < best
        best = np.where(closer, gap, best)
        out = np.where(closer, (start + t * length) / total, out)
        start += length
    return out
