"""Reduced spectator skeleton, skin weights and the solver that turns pose goals into matrices."""

import numpy as np

BONES = [
    "pelvis", "spine_01", "spine_02", "spine_03", "neck_01", "head",
    "clavicle_l", "upperarm_l", "lowerarm_l", "hand_l",
    "clavicle_r", "upperarm_r", "lowerarm_r", "hand_r",
    "thigh_l", "calf_l", "foot_l", "thigh_r", "calf_r", "foot_r",
]  # fmt: skip
INDEX = {name: i for i, name in enumerate(BONES)}


def _owner(bone):
    if bone in INDEX:
        return bone
    if bone == "Root":
        return "pelvis"
    side = bone[-2:]
    return ("foot" if bone.startswith("ball") else "hand") + side


def joints_of(library, positions):
    """Rest joint centres for a body shape, measured on MakeHuman's joint cubes."""
    out = {}
    for bone in list(BONES) + ["middle_01_l", "middle_01_r", "index_01_l", "index_01_r",
                               "pinky_01_l", "pinky_01_r", "ball_l", "ball_r"]:  # fmt: skip
        cube = library.rig[bone]["head"]["cube_name"]
        ids = np.unique(library.faces[cube])
        out[bone] = positions[ids].mean(0)
    return out


def weights_of(library, count):
    """Dense vertex-by-bone weights with fingers and toes folded into hands and feet."""
    dense = np.zeros((count, len(BONES)))
    for bone, pairs in library.weights.items():
        column = INDEX[_owner(bone)]
        for vertex, weight in pairs:
            dense[vertex, column] += weight
    return dense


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


def two_bone(root, target, upper, lower, pole):
    """Middle joint and end of a two-bone chain, bending toward `pole`."""
    line = target - root
    reach = np.clip(np.linalg.norm(line), abs(upper - lower) * 1.05, (upper + lower) * 0.985)
    along = unit(line)
    a = (upper**2 - lower**2 + reach**2) / (2 * reach)
    h = np.sqrt(max(0, upper**2 - a**2))
    bend = unit(np.asarray(pole) - along * np.dot(pole, along))
    return root + along * a + bend * h, root + along * reach


class Solver:
    """Places one body's joints for a pose and returns rest-to-pose matrices per bone."""

    def __init__(self, rest):
        self.rest = rest
        length = lambda a, b: np.linalg.norm(rest[a] - rest[b])
        self.arm = (length("upperarm_l", "lowerarm_l"), length("lowerarm_l", "hand_l"))
        self.leg = (length("thigh_l", "calf_l"), length("calf_l", "foot_l"))
        self.ankle = rest["foot_l"][1] - self.floor()

    def floor(self):
        return self.rest["ball_l"][1] - 0.022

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
        collar, shoulder, elbow, wrist = (
            b + side for b in ("clavicle_", "upperarm_", "lowerarm_", "hand_")
        )
        child(collar, "spine_03")
        shrug = spec.get("shrug", 0)
        rot[collar] = rot["spine_03"] @ euler(roll=sign * shrug)
        child(shoulder, collar)
        anchor, basis = self._anchor(spec["to"], side, rot, at)
        reach = sum(self.arm)
        offset = np.array(spec["offset"], float) * [sign, 1, 1] * reach
        target = anchor + basis @ offset
        pole = rot["spine_03"] @ (np.array(spec.get("pole", (0.7, -1, -0.5)), float) * [sign, 1, 1])
        at[elbow], at[wrist] = two_bone(at[shoulder], target, *self.arm, pole)
        up0, low0 = rest[elbow] - rest[shoulder], rest[wrist] - rest[elbow]
        up1, low1 = at[elbow] - at[shoulder], at[wrist] - at[elbow]
        hinge0, hinge1 = np.cross(up0, low0), np.cross(up1, low1)
        rot[shoulder] = frame(up1, hinge1) @ frame(up0, hinge0).T
        rot[elbow] = frame(low1, hinge1) @ frame(low0, hinge0).T
        palm = spec.get("palm")
        if palm is None:
            rot[wrist] = rot[elbow]
            return
        mirror = np.array([sign, 1, 1])
        along = rot["spine_03"] @ (np.array(spec["fingers"], float) * mirror)
        faces = rot["spine_03"] @ (np.array(palm, float) * mirror)
        hand0 = rest["middle_01_" + side] - rest[wrist]
        across = rest["index_01_" + side] - rest["pinky_01_" + side]
        palm0 = np.cross(across, hand0) * -sign
        rot[wrist] = frame(along, faces) @ frame(hand0, palm0).T

    def _anchor(self, name, side, rot, at):
        if name == "mouth":
            return at["head"] + rot["head"] @ (self.face - self.rest["head"]), rot["head"]
        if name == "knee":
            return at["calf_" + side], np.eye(3)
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
