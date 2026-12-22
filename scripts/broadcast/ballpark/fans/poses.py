"""Key poses for spectators and vendors.

A pose is a set of goals (hip height, spine angles, where each hand and foot goes); `Solver`
places every body in it, so a child's feet dangle where an adult's rest on the concrete. The
browser blends neighbouring keys. Hand offsets are fractions of arm length, or metres where the hand
touches something, mirrored for the right arm: +x is away from the body's midline, +y up, +z forward.
"""

SEAT_HEIGHT = 0.43

CHAIR = dict(back=((0.42, -0.26), (0.62, -0.33), (0.86, -0.37)), rest=(0.266, 0.6, 0.1))
"""The back of a stadium chair as (height, depth), and where a palm lies at the end of its left
armrest. `nearSeat` in `ballpark/seats.ts` draws it."""

# How far fingers bend: at the knuckles, in the middle, and the thumb across the palm.
FLAT, SOFT, OVER_EDGE = (2, 2, 6), (8, 12, 10), (34, 30, 16)
AROUND_CUP, AROUND_PHONE, FIST = (38, 48, 42), (20, 62, 26), (62, 78, 48)

# Hands ---------------------------------------------------------------------------------------
# `touch` names the point of the hand that goes to the spot; without it, that is the wrist.
def touching(**k):
    return dict(dict(touch="palm", metres=True, level=True), **k)


ON_THIGH = touching(to="thigh", share=0.62, inward=-0.005, toe_in=14, pole=(0.75, -0.2, -0.9), curl=SOFT)
ON_KNEE = touching(to="thigh", share=0.84, inward=0.0, toe_in=8, pole=(0.8, -0.1, -0.7), curl=(18, 22, 8))
UP_THIGH = touching(to="thigh", share=0.42, inward=0.0, toe_in=30, pole=(0.8, -0.3, -1), curl=SOFT)
LAP_FAR = touching(to="thigh", share=0.52, inward=0.03, toe_in=62, pole=(0.8, -0.5, -0.8), curl=SOFT)
LAP_NEAR = touching(to="thigh", share=0.26, inward=0.03, toe_in=62, pole=(0.8, -0.5, -1), curl=SOFT)
BETWEEN_KNEES = dict(to="seat", metres=True, level=True, offset=(0.055, 0.53, 0.33), pole=(1, -0.15, 0.05), fingers=(-0.55, -0.35, 0.75), palm=(-0.85, 0, -0.5), curl=(26, 34, 18))
ON_REST = touching(to="seat", offset=CHAIR["rest"], pole=(0.55, -0.5, -1), fingers=(-0.05, -0.05, 1), palm=(0, -1, 0), curl=OVER_EDGE)
BY_SIDE = dict(to="shoulder", offset=(0.12, -0.96, 0.08), pole=(0.4, 0, -1), fingers=(-0.05, -1, 0.15), palm=(-1, 0, 0), curl=(20, 26, 14))
ON_HIP = touching(to="root", offset=(0.165, 0.09, 0.02), pole=(1, 0, -0.5), fingers=(-0.35, -0.55, 0.75), palm=(-0.95, 0, -0.3), curl=(14, 20, 4))
CROSSED_UNDER = dict(to="chest", offset=(-0.2, -0.2, 0.12), pole=(0.9, -0.9, -0.2), fingers=(-1, 0.25, 0.1), palm=(0, 0, -1), curl=(24, 24, 20))
CROSSED_OVER = dict(to="chest", offset=(-0.16, -0.12, 0.2), pole=(0.9, -0.8, -0.1), fingers=(-1, 0.1, -0.2), palm=(0, -0.2, -1), curl=(30, 30, 20))
CUP_LAP = touching(to="thigh", share=0.6, inward=0.0, toe_in=22, touch="edge", above=0.004, palm=(-1, 0, 0), pole=(0.8, -0.4, -0.9), curl=AROUND_CUP)
CUP_MOUTH = touching(to="mouth", touch="grip", offset=(0.0, -0.09, 0.075), pole=(0.8, -0.9, 0.1), fingers=(-0.75, 0.05, 0.35), palm=(-0.35, 0, -0.9), curl=AROUND_CUP)
SNACK_LAP = touching(to="thigh", share=0.55, inward=0.02, toe_in=40, touch="edge", above=0.004, palm=(-0.9, 0.2, -0.3), pole=(0.8, -0.5, -0.9), curl=FIST)
BITE = touching(to="mouth", touch="grip", offset=(0.005, -0.075, 0.06), pole=(0.8, -0.9, 0), fingers=(-0.85, 0.1, 0.2), palm=(-0.2, 0.1, -1), curl=FIST)
# Upright in the right hand, fingers behind it and the thumb along its edge.
PHONE_LOW = touching(to="chest", touch="grip", offset=(0.02, -0.1, 0.24), pole=(0.75, -1, -0.25), fingers=(-1, 0.1, 0.12), palm=(-0.12, 0.62, -0.78), curl=AROUND_PHONE)
PHONE_UP = touching(to="mouth", touch="grip", offset=(0.05, 0.015, 0.3), pole=(0.7, -1, 0), fingers=(-1, 0.05, 0.1), palm=(-0.1, 0.1, -1), curl=AROUND_PHONE)
# Elbows hang by the ribs and the forearms do the work. The palms meet flat, fingers a little crossed.
CLAP = dict(to="chest", pole=(0.42, -1, -0.45), palm=(-1, 0, 0), fingers=(0, 0.6, 0.78), curl=FLAT)
CLAP_OPEN = touching(**dict(CLAP, offset=(0.115, -0.02, 0.215), fingers=(0.12, 0.5, 0.85), palm=(-1, 0.1, 0.1), curl=SOFT))
CLAP_SHUT = touching(**dict(CLAP, offset=(0.0, 0.0, 0.225)))
# One hand held flat, the other coming down on it, low in front of the belly.
CLAP_UNDER = dict(to="chest", pole=(0.6, -1, -0.5), fingers=(-0.62, 0.0, 0.78), palm=(0, 1, 0), curl=FLAT)
CLAP_OVER = dict(to="chest", pole=(0.7, -0.8, -0.45), fingers=(-0.45, 0.0, 0.9), palm=(0, -1, 0), curl=FLAT)
CLAP_UNDER_OPEN = touching(**dict(CLAP_UNDER, offset=(0.02, -0.145, 0.2), palm=(-0.15, 1, 0), curl=SOFT))
CLAP_UNDER_SHUT = touching(**dict(CLAP_UNDER, offset=(0.0, -0.115, 0.21)))
CLAP_OVER_OPEN = touching(**dict(CLAP_OVER, offset=(0.05, 0.03, 0.2), fingers=(-0.35, 0.3, 0.85), palm=(-0.45, -0.85, 0), curl=SOFT))
CLAP_OVER_SHUT = touching(**dict(CLAP_OVER, offset=(0.0, -0.115, 0.21)))
CLAP_HIGH = dict(to="mouth", pole=(1, -0.4, 0.25), fingers=(0, 1, 0.1), palm=(-1, 0, 0), curl=FLAT)
CLAP_HIGH_OPEN = touching(**dict(CLAP_HIGH, offset=(0.17, 0.27, 0.16), curl=SOFT))
CLAP_HIGH_SHUT = touching(**dict(CLAP_HIGH, offset=(0.0, 0.31, 0.17)))
ARM_UP = dict(to="shoulder", offset=(0.3, 0.88, 0.12), pole=(0.9, 0, 0.3), fingers=(0.1, 1, 0), palm=(-0.3, 0, 1), shrug=16, curl=(8, 10, 4))
ARM_UP_BENT = dict(to="shoulder", offset=(0.34, 0.68, 0.22), pole=(1, -0.2, 0.2), fingers=(0, 1, 0.1), palm=(-0.4, 0, 1), shrug=12, curl=(14, 18, 6))
PUMP_LOW = dict(to="shoulder", offset=(0.18, 0.1, 0.42), pole=(0.8, -1, -0.1), fingers=(0, 1, 0), palm=(-1, 0, -0.3), curl=FIST)
POINT = dict(to="shoulder", offset=(0.05, 0.05, 0.93), pole=(0.8, -1, -0.1), fingers=(0, 0.05, 1), palm=(-0.5, -0.85, 0), curl=(4, 10, 10))
WAVE_IN = dict(to="shoulder", offset=(0.04, 0.86, 0.15), pole=(1, 0, 0.3), fingers=(-0.35, 1, 0), palm=(0, 0, 1), shrug=16, curl=(6, 8, 2))
WAVE_OUT = dict(to="shoulder", offset=(0.5, 0.76, 0.1), pole=(0.8, -0.4, 0.2), fingers=(0.4, 1, 0), palm=(0, 0, 1), shrug=14, curl=(6, 8, 2))
ON_HEAD = touching(to="crown", offset=(0.055, 0.115, 0.0), pole=(1, 0.1, 0.35), fingers=(-0.8, 0.1, -0.35), palm=(-0.45, -1, 0), shrug=8, curl=(14, 18, 10))
AT_MOUTH = touching(to="mouth", offset=(0.042, -0.065, 0.03), pole=(0.7, -1, 0.1), fingers=(-0.25, 1, 0.05), palm=(-0.45, 0, -1), curl=(10, 14, 8))
CUPPED = touching(to="mouth", offset=(0.062, -0.01, 0.055), pole=(0.9, -0.7, 0.1), fingers=(-0.05, 0.75, 0.65), palm=(-1, 0, -0.1), curl=(16, 20, 12))
PALMS_OUT = dict(to="shoulder", offset=(0.4, -0.38, 0.52), pole=(0.4, -1, -0.7), fingers=(0.6, 0.1, 0.8), palm=(0, 1, 0.1), shrug=8, curl=(10, 14, 2))
TALKING = dict(to="chest", offset=(0.26, -0.12, 0.45), pole=(0.6, -1, -0.4), fingers=(0.1, 0.35, 0.9), palm=(-0.7, 0.6, 0), curl=(16, 22, 8))
STRETCH = dict(to="shoulder", offset=(0.0, 0.97, -0.02), pole=(1, 0, 0.1), fingers=(-0.35, 1, 0), palm=(-0.3, 0, 1), shrug=20, curl=(30, 40, 20))
ON_FRIEND = dict(to="shoulder", offset=(0.66, 0.06, -0.12), pole=(0.3, -1, -0.5), fingers=(1, -0.25, 0.35), palm=(0, -1, 0.1), shrug=8, curl=(26, 24, 10))
TRAY = dict(to="chest", offset=(0.26, -0.36, 0.32), pole=(0.7, -1, -0.8), fingers=(-0.1, 0.05, 1), palm=(-0.6, 0.8, 0), curl=(34, 40, 10))
SWING_FORE = dict(to="shoulder", offset=(0.1, -0.86, 0.32), pole=(0.3, -0.3, -1), fingers=(-0.05, -0.85, 0.5), palm=(-1, 0, 0), curl=(24, 30, 16))
SWING_BACK = dict(to="shoulder", offset=(0.14, -0.9, -0.24), pole=(0.3, 0, -1), fingers=(0, -1, -0.1), palm=(-1, 0, 0), curl=(24, 30, 16))


# Feeling about on the floor for a loose ball, one hand and then the other.
GRAB = dict(to="shoulder", offset=(-0.05, -0.93, 0.22), pole=(0.8, 0, -0.6), fingers=(-0.2, -1, 0.2), palm=(-0.4, 0, -1), curl=(24, 24, 10))
GRAB_WIDE = dict(to="shoulder", offset=(0.3, -0.72, 0.34), pole=(0.9, 0.2, -0.4), fingers=(0.2, -1, 0.3), palm=(-0.5, 0, -1), curl=(14, 18, 6))
BALL_UP = dict(to="shoulder", offset=(0.12, 0.95, 0.1), pole=(0.9, 0, 0.3), fingers=(-0.1, 1, 0.15), palm=(-0.2, 0, 1), shrug=18, curl=(34, 40, 30))


# How far forward an ankle may go before the shoe meets the chair in the next row.
TOES_ROOM = 0.225
# Someone on their feet has their calves against their own chair, and their toes behind the
# railing when they are in the first row.
STANDING = 0.21


def _legs(solver, root, splay, tuck, crossed=None):
    """Seated legs: thighs on the seat, feet on the floor when they reach it."""
    thigh, calf = solver.leg
    legs = {}
    for side in "lr":
        out = splay + (0.012 if side == "l" else -0.012)
        foot_y = max(solver.ankle, root[1] - 0.03 - calf * 0.98)
        foot = [0.085 + out, foot_y, min(TOES_ROOM, root[2] + thigh * 0.93) + tuck]
        legs["leg_" + side] = dict(foot=foot, pole=(0.1 + out, 1, 0.55))
    if crossed:
        # One ankle over the other. There is no room to put a leg over a knee.
        legs["leg_" + crossed]["foot"] = [-0.03, foot_y + 0.055, foot[2] + 0.03]
        legs["leg_" + crossed]["pitch"] = 10
    return legs


def _sit(solver, left, right, lean=0, chest=(6, 0, 0), head=(4, 0, 0), splay=0.045, tuck=0.0, crossed=None, forward=0.0):
    size = sum(solver.leg) / 0.86
    root = (0.0, SEAT_HEIGHT + 0.155 * size, -0.125 + 0.03 * (1 - size) + forward)
    pose = dict(root=root, pelvis=(-14 + lean * 0.45, 0, 0), chest=chest, head=head,
                arm_l=left, arm_r=right, **_legs(solver, root, splay, tuck, crossed))  # fmt: skip
    # Whoever leans back does so against their chair, not through it.
    pose["root"] = (root[0], root[1], root[2] + max(0, solver.into_chair(pose, CHAIR["back"])))
    return pose


def _stand(solver, left, right, chest=(2, 0, 0), head=(4, 0, 0), sway=0.0, bend=0.012, stance=0.1, up=0.0, fold=0, z=STANDING):
    legs = sum(solver.leg)
    root = (sway, legs * (0.985 - bend) + solver.ankle + up, z)
    foot = lambda at: dict(foot=(stance, solver.ankle + up, z + at), pole=(0.2, 0, 1))
    return dict(root=root, pelvis=(2 + fold, 0, sway * -40), chest=chest, head=head, arm_l=left, arm_r=right,
                leg_l=foot(0.02), leg_r=foot(-0.02))  # fmt: skip


# Half the distance from one aisle step to the next: how far each foot is from the hips when both
# are down. `walkers.ts` tilts these poses to the slope, which puts every foot flat on its step.
HALF_STEP = 0.21


def _climb(solver, phase, left, right):
    """Four keys of a stride on stairs: left contact, left passing, right contact, right passing."""
    legs = sum(solver.leg)
    lead = "l" if phase < 2 else "r"
    trail = "r" if lead == "l" else "l"
    contact = phase % 2 == 0
    lean = 0.015 if lead == "l" else -0.015
    root = (lean, legs * (0.915 if contact else 0.955) + solver.ankle, 0.02)
    pose = dict(root=root, pelvis=(7, 0, lean * -60), chest=(5, 0, 0), head=(6, 0, 0), arm_l=left, arm_r=right)
    front, back = (HALF_STEP, -HALF_STEP) if contact else (0.0, -0.04)
    pose["leg_" + lead] = dict(foot=(0.08, solver.ankle, front), pole=(0.05, 0, 1))
    lift, pitch = (0.02, 12) if contact else (0.24, 20)
    pose["leg_" + trail] = dict(foot=(0.08, solver.ankle + lift, back), pitch=pitch, pole=(0.05, 0, 1))
    return pose


def key_poses(s):
    """Ordered name → pose. The order is the order of rows in the shipped texture."""
    sit = lambda *a, **k: _sit(s, *a, **k)
    stand = lambda *a, **k: _stand(s, *a, **k)
    rise = _sit(s, ON_KNEE, ON_KNEE, lean=60, chest=(26, 0, 0), head=(-14, 0, 0))
    rise["root"] = (0, rise["root"][1] + 0.12, -0.04)
    poses = {
        "sit": sit(ON_THIGH, ON_THIGH),
        "sit_lap": sit(LAP_FAR, LAP_NEAR, chest=(9, 0, 0), splay=0.03),
        "sit_back": sit(ON_REST, ON_THIGH, lean=-4, chest=(2, 0, 3), head=(8, 0, 0), splay=0.07),
        "sit_crossed": sit(ON_REST, UP_THIGH, lean=-3, chest=(5, 0, -3), crossed="l"),
        "sit_forward": sit(BETWEEN_KNEES, BETWEEN_KNEES, lean=42, chest=(20, 0, 0), head=(-20, 0, 0), splay=0.085),
        "sit_arms_folded": sit(CROSSED_UNDER, CROSSED_OVER, lean=-4, chest=(3, 0, 0), splay=0.06),
        "sit_knees": sit(ON_KNEE, ON_KNEE, lean=16, chest=(12, 0, 0), head=(-4, 0, 0), splay=0.06),
        "sit_clap_open": sit(CLAP_OPEN, CLAP_OPEN, chest=(6, 0, 0), head=(3, 0, 0)),
        "sit_clap_shut": sit(CLAP_SHUT, CLAP_SHUT, chest=(7, 0, 0), head=(3, 0, 0)),
        "sit_clap_low_open": sit(CLAP_UNDER_OPEN, CLAP_OVER_OPEN, chest=(7, -2, -1), head=(4, 2, 0)),
        "sit_clap_low_shut": sit(CLAP_UNDER_SHUT, CLAP_OVER_SHUT, chest=(8, 0, -1), head=(4, 2, 0)),
        "sit_cup": sit(ON_THIGH, CUP_LAP),
        "sit_drink": sit(ON_THIGH, CUP_MOUTH, lean=-4, chest=(0, 0, 0), head=(-10, 0, 0)),
        "sit_snack": sit(ON_THIGH, SNACK_LAP, chest=(10, 0, 0), head=(10, 0, 0)),
        "sit_bite": sit(ON_THIGH, BITE, chest=(10, 0, 0), head=(6, 0, 0)),
        "sit_phone": sit(ON_THIGH, PHONE_LOW, chest=(10, 0, 0), head=(24, 0, 0)),
        "sit_photo": sit(ON_THIGH, PHONE_UP, chest=(4, 0, 0), head=(0, 0, 0)),
        "sit_talk_left": sit(TALKING, ON_THIGH, chest=(6, 20, -3), head=(3, 34, 4)),
        "sit_talk_right": sit(ON_THIGH, TALKING, chest=(6, -20, 3), head=(3, -34, -4)),
        "sit_point": sit(ON_THIGH, POINT, lean=14),
        "sit_slump": sit(ON_HEAD, ON_THIGH, lean=20, chest=(18, 0, 0), head=(18, 0, 6)),
        "sit_gasp": sit(AT_MOUTH, AT_MOUTH, lean=10, chest=(4, 0, 0), head=(-4, 0, 0)),
        "rise": rise,
        "stand": stand(BY_SIDE, BY_SIDE),
        "stand_stairs": stand(BY_SIDE, BY_SIDE, z=0.12),
        "stand_folded": stand(CROSSED_UNDER, CROSSED_OVER, sway=0.03),
        "stand_hips": stand(ON_HIP, ON_HIP, sway=-0.03, stance=0.13),
        "stand_clap_open": stand(CLAP_OPEN, CLAP_OPEN, chest=(2, 0, 0), sway=0.01),
        "stand_clap_shut": stand(CLAP_SHUT, CLAP_SHUT, chest=(3.5, 0, 0), sway=0.01),
        "stand_clap_low_open": stand(CLAP_UNDER_OPEN, CLAP_OVER_OPEN, chest=(4, -2, -1), sway=-0.012),
        "stand_clap_low_shut": stand(CLAP_UNDER_SHUT, CLAP_OVER_SHUT, chest=(5, 0, -1), sway=-0.012),
        "clap_high_open": stand(CLAP_HIGH_OPEN, CLAP_HIGH_OPEN, chest=(-3, 0, 0), head=(-8, 0, 0)),
        "clap_high_shut": stand(CLAP_HIGH_SHUT, CLAP_HIGH_SHUT, chest=(-1.5, 0, 0), head=(-8, 0, 0)),
        "arms_up": stand(ARM_UP, ARM_UP, chest=(-8, 0, 0), head=(-10, 0, 0), up=0.03),
        "arms_up_low": stand(ARM_UP_BENT, ARM_UP_BENT, chest=(0, 0, 0), bend=0.012),
        "jump": stand(ARM_UP, ARM_UP, chest=(-6, 0, 0), head=(-8, 0, 0), up=0.17),
        "pump_low": stand(BY_SIDE, PUMP_LOW, chest=(6, 6, 0), bend=0.012),
        "pump_high": stand(BY_SIDE, ARM_UP, chest=(-4, -6, 0)),
        "wave_in": stand(BY_SIDE, WAVE_IN, head=(-4, 0, 0)),
        "wave_out": stand(BY_SIDE, WAVE_OUT, head=(-4, 0, 0)),
        "hands_on_head": stand(ON_HEAD, ON_HEAD, chest=(2, 0, 0), head=(4, 0, 0)),
        "gasp": stand(AT_MOUTH, AT_MOUTH, chest=(8, 0, 0)),
        "jeer": stand(CUPPED, CUPPED, chest=(10, 0, 0), head=(-6, 0, 0)),
        "palms_out": stand(PALMS_OUT, PALMS_OUT, chest=(-2, 0, 0), head=(-4, 0, 0)),
        "stretch_left": stand(STRETCH, STRETCH, chest=(-4, 0, 16), head=(-4, 0, 6), sway=0.04),
        "stretch_right": stand(STRETCH, STRETCH, chest=(-4, 0, -16), head=(-4, 0, -6), sway=-0.04),
        "sway_left": stand(BY_SIDE, BY_SIDE, chest=(0, 4, 9), head=(-3, 0, 4), sway=0.055),
        "sway_right": stand(BY_SIDE, BY_SIDE, chest=(0, -4, -9), head=(-3, 0, -4), sway=-0.055),
        "arm_left_left": stand(ON_FRIEND, BY_SIDE, chest=(0, 0, 9), head=(-3, 0, 4), sway=0.055),
        "arm_left_right": stand(ON_FRIEND, BY_SIDE, chest=(0, 0, -9), head=(-3, 0, -4), sway=-0.055),
        "arm_right_left": stand(BY_SIDE, ON_FRIEND, chest=(0, 0, 9), head=(-3, 0, 4), sway=0.055),
        "arm_right_right": stand(BY_SIDE, ON_FRIEND, chest=(0, 0, -9), head=(-3, 0, -4), sway=-0.055),
    }
    for i in range(4):
        left, right = (SWING_BACK, SWING_FORE) if i < 2 else (SWING_FORE, SWING_BACK)
        poses[f"walk_{i}"] = _climb(s, i, *((left, right) if i % 2 == 0 else (BY_SIDE, BY_SIDE)))
        poses[f"vend_{i}"] = _climb(s, i, TRAY, TRAY)
    poses["vend_call"] = stand(TRAY, CUPPED, z=0.12, chest=(-3, 0, 0), head=(-6, 0, 0))
    poses["vend_stand"] = stand(TRAY, TRAY, z=0.12)
    poses["stoop_left"] = stand(GRAB, GRAB_WIDE, chest=(24, 10, 5), head=(-6, 8, 0), bend=0.2, stance=0.16, fold=36)
    poses["stoop_right"] = stand(GRAB_WIDE, GRAB, chest=(28, -10, -5), head=(-4, -8, 0), bend=0.24, stance=0.16, fold=36)
    poses["ball_up"] = stand(PALMS_OUT, BALL_UP, chest=(-6, -4, 0), head=(-8, 0, 0))
    return poses
