"""The twelve body types. Skin, hair colour, clothing and accessories vary per person at run time."""

WHITE, BLACK, ASIAN = "caucasian", "african", "asian"


def _shape(gender, age, muscle, weight, height, **race):
    return dict(gender=gender, age=age, muscle=muscle, weight=weight, height=height, race=race)


SHORT = dict()
CROP = dict(top=0.010, sides=0.004)
RECEDING = dict(front=0.72, top=0.007, sides=0.007)
SWEPT = dict(top=0.034, sides=0.016, parted=1)
CURLY = dict(top=0.045, sides=0.036, curl=0.006, taper=0.014)
LONG = dict(length=0.2, parted=1, back=2.1)
VERY_LONG = dict(length=0.29, top=0.02, back=2.1)
BOB = dict(length=0.09, top=0.026, sides=0.03, back=2.1, taper=0.02)
TAIL = dict(tail=0.24, top=0.012, sides=0.008)
SET = dict(top=0.04, sides=0.034, curl=0.003, taper=0.012)

CAST = [
    dict(name="man_slim", stature=1.80, shape=_shape(1, 0.5, 0.5, 0.36, 0.6, caucasian=0.7, african=0.3), hair=[SHORT, CURLY, SWEPT]),
    dict(name="man", stature=1.78, shape=_shape(1, 0.6, 0.56, 0.56, 0.55, caucasian=0.6, asian=0.4), hair=[SHORT, CROP, SWEPT]),
    dict(name="man_heavy", stature=1.82, shape=_shape(1, 0.66, 0.5, 0.92, 0.55, caucasian=0.5, african=0.5), hair=[SHORT, CROP, RECEDING]),
    dict(name="man_old", stature=1.72, shape=_shape(1, 0.9, 0.35, 0.6, 0.45, caucasian=0.8, asian=0.2), hair=[RECEDING, SHORT, CROP]),
    dict(name="woman_slim", stature=1.67, shape=_shape(0, 0.5, 0.5, 0.4, 0.55, asian=0.5, caucasian=0.5), hair=[LONG, TAIL, BOB]),
    dict(name="woman", stature=1.64, shape=_shape(0, 0.6, 0.46, 0.6, 0.5, african=0.5, caucasian=0.5), hair=[LONG, CURLY, TAIL]),
    dict(name="woman_heavy", stature=1.63, shape=_shape(0, 0.66, 0.42, 0.9, 0.45, caucasian=0.7, african=0.3), hair=[BOB, LONG, CURLY]),
    dict(name="woman_old", stature=1.58, shape=_shape(0, 0.88, 0.32, 0.58, 0.4, caucasian=0.7, asian=0.3), hair=[SET, BOB, CURLY]),
    dict(name="teen_boy", stature=1.68, shape=_shape(1, 0.33, 0.48, 0.42, 0.5, african=0.4, asian=0.6), hair=[SWEPT, CURLY, CROP]),
    dict(name="teen_girl", stature=1.60, shape=_shape(0, 0.33, 0.45, 0.45, 0.5, caucasian=0.6, african=0.4), hair=[VERY_LONG, TAIL, CURLY]),
    dict(name="boy", stature=1.32, shape=_shape(1, 0.17, 0.5, 0.5, 0.5, caucasian=0.5, african=0.5), hair=[SHORT, SWEPT, CURLY]),
    dict(name="girl", stature=1.22, shape=_shape(0, 0.15, 0.5, 0.48, 0.5, caucasian=0.4, asian=0.6), hair=[LONG, TAIL, BOB]),
    dict(name="vendor", stature=1.78, shape=_shape(1, 0.52, 0.58, 0.52, 0.55, african=0.4, caucasian=0.6), hair=[SHORT, CROP, CURLY], vendor=True),
]  # fmt: skip
