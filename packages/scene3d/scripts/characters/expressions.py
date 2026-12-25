"""The few facial shapes that close-ups need, mixed from the avatars' own blend shapes.

Left and right are the person's own. Each value is how much of an original shape goes in.
"""

EXPRESSIONS = {
    "blink": {"AK_09_EyeBlinkLeft": 1, "AK_10_EyeBlinkRight": 1},
    "look_left": {"AK_15_EyeLookOutLeft": 1, "AK_14_EyeLookInRight": 1},
    "look_right": {"AK_13_EyeLookInLeft": 1, "AK_16_EyeLookOutRight": 1},
    "look_up": {"AK_17_EyeLookUpLeft": 1, "AK_18_EyeLookUpRight": 1},
    "look_down": {"AK_11_EyeLookDownLeft": 1, "AK_12_EyeLookDownRight": 1},
    "brow_down": {"AK_01_BrowDownLeft": 1, "AK_02_BrowDownRight": 1},
    "brow_up": {"AK_03_BrowInnerUp": 1, "AK_04_BrowOuterUpLeft": 0.7, "AK_05_BrowOuterUpRight": 0.7},
    "squint": {"AK_19_EyeSquintLeft": 1, "AK_20_EyeSquintRight": 1, "AK_07_CheekSquintLeft": 0.5, "AK_08_CheekSquintRight": 0.5},
    "smile": {"AK_44_MouthSmileLeft": 1, "AK_45_MouthSmileRight": 1},
    "frown": {"AK_30_MouthFrownLeft": 1, "AK_31_MouthFrownRight": 1},
    "press": {"AK_36_MouthPressLeft": 1, "AK_37_MouthPressRight": 1},
    "open": {"AK_25_JawOpen": 1},
    "chew": {"AK_24_JawLeft": 1},
    "wince": {
        "AK_46_MouthStretchLeft": 0.7, "AK_47_MouthStretchRight": 0.7, "AK_48_MouthUpperUpLeft": 0.5, "AK_49_MouthUpperUpRight": 0.5,
        "AK_50_NoseSneerLeft": 0.6, "AK_51_NoseSneerRight": 0.6,
    },
    "pucker": {"AU_18_LipPuckerer": 1, "AK_38_MouthPucker": 1, "AK_32_MouthFunnel": 0.5},
    "puff": {"SR_01_Cheek_Puff_Left": 1, "SR_02_Cheek_Puff_Right": 1, "AK_06_CheekPuff": 0.6},
}  # fmt: skip
