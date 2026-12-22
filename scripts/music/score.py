"""The score of the main theme, in beats.

A note is (start beat, length in beats, MIDI pitch) with an optional change in strength.
MELODY is the tune the game has always had: the same pitches, beats and lengths as
HOME_MELODY_NOTES in src/features/gameplay/utils/homeMusicNotes.ts. Do not change it.
"""

import numpy as np

BPM = 116.0
PARTS = {}


def play(part, b, notes, vel=95):
    for x in notes:
        PARTS.setdefault(part, []).append((b + x[0], x[1], x[2], vel + (x[3] if len(x) > 3 else 0)))


def drop(part, start, end):
    """Takes out what a part plays between two beats."""
    PARTS[part] = [n for n in PARTS[part] if not start <= n[0] < end]


def up(ns, k):
    return [(n[0], n[1], n[2] + k) + tuple(n[3:]) for n in ns]


MELODY = [
    (0, 0.9, 72),
    (1, 0.9, 76),
    (2, 0.9, 79),
    (3, 0.95, 81),
    (4, 0.47, 79),
    (4.5, 0.47, 76),
    (5, 0.95, 74),
    (6, 1.9, 72),
    (8, 0.9, 76),
    (9, 0.45, 76),
    (9.5, 0.45, 79),
    (10, 0.95, 81),
    (11, 0.95, 79),
    (12, 0.95, 76),
    (13, 0.45, 74),
    (13.5, 0.45, 72),
    (14, 1.95, 67),
]
# third below the tune, chosen from the chord under it
THIRD_BELOW = [
    (0, 0.9, 67),
    (1, 0.9, 72),
    (2, 0.9, 76),
    (3, 0.95, 77),
    (4, 0.47, 76),
    (4.5, 0.47, 72),
    (5, 0.95, 71),
    (6, 1.9, 69),
    (8, 0.9, 72),
    (9, 0.45, 71),
    (9.5, 0.45, 76),
    (10, 0.95, 77),
    (11, 0.95, 76),
    (12, 0.95, 72),
    (13, 0.45, 71),
    (13.5, 0.45, 69),
    (14, 1.95, 62),
]
INNER = [
    (0, 1.9, 64),
    (2, 0.9, 72),
    (3, 0.95, 72),
    (4, 0.95, 67),
    (5, 0.95, 67),
    (6, 1.9, 64),
    (8, 0.95, 69),
    (9, 0.95, 67),
    (10, 0.95, 72),
    (11, 0.95, 72),
    (12, 0.95, 67),
    (13, 0.95, 65),
    (14, 1.95, 59),
]
CHORDS = [
    (0, 3, 48, (55, 60, 64)),
    (3, 1, 53, (57, 60, 65)),
    (4, 1, 55, (55, 60, 64)),
    (5, 1, 47, (55, 59, 62)),
    (6, 1, 45, (57, 60, 64)),
    (7, 1, 43, (57, 60, 64)),
    (8, 1, 45, (57, 60, 64)),
    (9, 1, 40, (55, 59, 64)),
    (10, 1, 41, (57, 60, 65)),
    (11, 1, 40, (55, 60, 67)),
    (12, 1, 43, (55, 60, 64)),
    (13, 1, 38, (57, 60, 65)),
    (14, 2, 43, (55, 59, 62)),
]
ANSWER = [
    (0, 2, 67),
    (2, 1, 64),
    (3, 1, 65),
    (4, 1, 67),
    (5, 1, 65),
    (6, 1, 64),
    (7, 1, 67),
    (8, 1, 69),
    (9, 1, 71),
    (10, 1, 72),
    (11, 1, 72),
    (12, 1, 67),
    (13, 1, 69),
    (14, 1, 71),
    (15, 1, 74),
]


def chords(b, k=0, v=80, ch=CHORDS, strings=True, brass=False, bass=True):
    for s, d, r, t in ch:
        lo = r + k
        if strings:
            play("viola", b, [(s, d, t[1] + k), (s, d, t[2] + k)], v)
            play("cello", b, [(s, d, t[0] + k - (12 if lo < 44 and t[0] + k > 60 else 0))], v)
        if bass:
            play("bass", b, [(s, d, (lo - 12) if lo - 12 >= 28 else lo)], v + 8)
            play("cello", b, [(s, d, lo)], v)
        if brass:
            play(
                "tbn",
                b,
                [
                    (s, d * 0.95, min(t[0] + k, 63)),
                    (s, d * 0.95, t[1] + k - 12 if t[1] + k - 12 >= 46 else t[1] + k),
                ],
                v + 8,
            )
            play("tuba", b, [(s, d * 0.95, lo - 12 if lo - 12 >= 31 else lo)], v + 8)


def march(b, bars, v=60, full=False):
    for i in range(bars):
        o = b + 4 * i
        for s, dv in (
            (0, 8),
            (1, 0),
            (1.5, -14),
            (1.75, -10),
            (2, 6),
            (3, 0),
            (3.25, -16),
            (3.5, -8),
            (3.75, -10),
        ):
            play("snare", o, [(s, 0.2, 38)], v + dv)
        play("bd", o, [(0, 1, 36)], v + 35)
        if full:
            play("bd", o, [(2, 1, 36)], v + 22)


def eighths(b, ch=CHORDS, k=0, v=78):  # driving eighths in the strings
    for s, d, r, t in ch:
        for j in range(int(d * 2)):
            n = t[(j * 2 + int(s * 2)) % 3]
            play("vspic", b, [(s + j / 2, 0.3, n + 12 + k)], v + (8 if j == 0 else 0))
            play("vaspic", b, [(s + j / 2, 0.3, t[j % 3] + k)], v)


# Intro: fanfare on the theme's own first notes
b = 0
play("timproll", b, [(0, 3.9, 43)], 70)
play("cym", b, [(1.9, 2.1, 47)], 80)
play("bass", b, [(0, 8, 31)], 85)
play("cello", b, [(0, 4, 43), (4, 4, 43)], 82)
play("viola", b, [(0, 4, 55), (4, 4, 57)], 72)
FANFARE_1 = [(0, 0.7, 60), (0.75, 0.22, 60), (1, 0.95, 64), (2, 1.9, 67)]
play("horn", b, FANFARE_1, 100)
play("tbn", b, up(FANFARE_1, -12), 88)
FANFARE_2 = [(4, 0.7, 65), (4.75, 0.22, 65), (5, 0.95, 69), (6, 1.9, 72)]
play("tpt", b, FANFARE_2, 100)
play("horn", b, up(FANFARE_2, -5), 98)
play("tbn", b, [(4, 2, 53), (6, 2, 57)], 90)
FANFARE_3 = [(8, 0.7, 72), (8.75, 0.22, 72), (9, 0.95, 76), (10, 1.9, 79)]
play("tpt", b, FANFARE_3, 108)
play("tpt2", b, [(8, 0.7, 67), (8.75, 0.22, 67), (9, 0.95, 72), (10, 1.9, 76)], 104)
play("horn", b, [(8, 1.9, 64), (10, 1.9, 67)], 104)
play("tbn", b, [(8, 3.8, 55), (8, 3.8, 60)], 100)
play("tuba", b, [(8, 3.8, 36)], 100)
play("vln", b, [(8, 2, 76), (10, 2, 79)], 92)
play("viola", b, [(8, 4, 60), (8, 4, 64)], 86)
play("cello", b, [(8, 4, 48)], 90)
play("bass", b, [(8, 4, 36)], 95)
play("timp", b, [(8, 1, 48), (9.5, 0.4, 48), (10, 1, 43)], 105)
play("cym", b, [(8, 3, 49)], 85)
play("bd", b, [(8, 1, 36)], 98)
play("tpt", b, [(12, 2.6, 79)], 110)
play("tpt2", b, [(12, 2.6, 74)], 106)
play("horn", b, [(12, 2.6, 67), (12, 2.6, 71)], 104)
play("tbn", b, [(12, 2.6, 55), (12, 2.6, 62)], 100)
play("tuba", b, [(12, 2.6, 31)], 100)
play("vln", b, [(12, 2, 83), (14, 0.5, 79), (14.5, 0.5, 77), (15, 0.5, 76), (15.5, 0.5, 74)], 92)
play("viola", b, [(12, 4, 62), (12, 4, 65)], 84)
play("cello", b, [(12, 4, 43)], 90)
play("bass", b, [(12, 4, 31)], 95)
play("timproll", b, [(12, 3.9, 43)], 96)
play("cym", b, [(13.9, 2.1, 47)], 100)
# A1: horns and cellos carry the tune, warm, light march
b = 16
play("horn", b, up(MELODY, -12), 96)
play("horn2", b, up(THIRD_BELOW, -12), 80)
play("cello2", b, up(MELODY, -12), 88)
chords(b, v=66)
eighths(b, v=64)
march(b, 4, 38)
play("cym", b, [(0, 3, 49)], 70)
play("timp", b, [(0, 1, 48), (8, 0.8, 45), (14, 0.4, 43), (15, 0.4, 43)], 78)
play("flute", b, [(14, 0.5, 79), (14.5, 0.5, 83), (15, 0.5, 86), (15.5, 0.5, 83)], 84)
# A2: trumpets and violins, horn answer
b = 32
play("tpt", b, MELODY, 104)
play("tpt2", b, THIRD_BELOW, 92)
play("vln", b, MELODY, 92)
play("horn", b, ANSWER, 86)
chords(b, v=76, brass=True)
eighths(b, v=72)
march(b, 4, 50, True)
play("cym", b, [(0, 3, 49), (8, 3, 51)], 86)
play(
    "timp",
    b,
    [
        (0, 1, 48),
        (3, 0.5, 48),
        (4, 0.8, 43),
        (8, 0.8, 45),
        (12, 0.5, 43),
        (14, 0.4, 43),
        (14.5, 0.4, 43),
        (15, 0.4, 43),
    ],
    90,
)
play("flute", b, [(6, 0.33, 84), (6.33, 0.33, 88), (6.66, 0.33, 91), (7, 0.9, 88)], 84)
# B: broad singing middle, strings and horns
b = 48
MIDDLE = [
    (0, 1.45, 72),
    (1.5, 0.45, 69),
    (2, 0.95, 72),
    (3, 0.95, 77),
    (4, 1.45, 76),
    (5.5, 0.45, 74),
    (6, 1.95, 72),
    (8, 1.45, 74),
    (9.5, 0.45, 72),
    (10, 0.95, 74),
    (11, 0.95, 77),
    (12, 2.9, 76),
    (15, 0.95, 72),
    (16, 1.45, 81),
    (17.5, 0.45, 79),
    (18, 0.95, 76),
    (19, 0.95, 72),
    (20, 1.45, 77),
    (21.5, 0.45, 76),
    (22, 0.95, 77),
    (23, 0.95, 81),
    (24, 1.45, 78),
    (25.5, 0.45, 76),
    (26, 0.95, 78),
    (27, 0.95, 81),
    (28, 1.95, 83),
    (30, 1.95, 86),
]
MIDDLE_CHORDS = [
    (0, 4, 41, (57, 60, 65)),
    (4, 4, 40, (55, 60, 64)),
    (8, 4, 38, (57, 62, 65)),
    (12, 4, 36, (55, 60, 64)),
    (16, 4, 45, (57, 60, 64)),
    (20, 4, 41, (57, 60, 65)),
    (24, 4, 42, (57, 60, 62)),
    (28, 4, 43, (59, 62, 65)),
]
play("vln", b, MIDDLE, 92)
play("cello2", b, up(MIDDLE[:13], -12), 84)
play("horn", b, up(MIDDLE[13:], -12), 94)
play("horn", b, [(s, d * 0.97, t[2]) for s, d, r, t in MIDDLE_CHORDS[:4]], 70)
chords(b, v=72, ch=MIDDLE_CHORDS)
play(
    "harp",
    b,
    [
        (s + j * 0.5, 1.5, n)
        for s, d, r, t in MIDDLE_CHORDS
        for j, n in enumerate((t[0] - 12, t[1] - 12, t[2] - 12, t[0], t[1], t[2], t[0] + 12, t[2]))
    ],
    78,
)
play(
    "flute",
    b,
    [(6, 0.5, 79), (6.5, 0.5, 84), (7, 0.9, 88), (14, 0.5, 79), (14.5, 0.5, 84), (15, 0.9, 91)],
    80,
)
play(
    "tbn",
    b,
    [(s, 3.9, t[0]) for s, d, r, t in MIDDLE_CHORDS[4:]]
    + [(s, 3.9, r + 12 if r + 12 <= 56 else r) for s, d, r, t in MIDDLE_CHORDS[4:]],
    88,
)
play("tuba", b, [(s, 3.9, r if r < 43 else r - 12) for s, d, r, t in MIDDLE_CHORDS[4:]], 88)
play("tpt", b, [(28, 0.7, 79), (28.75, 0.22, 79), (29, 0.95, 79), (30, 1.9, 83)], 102)
play("tpt2", b, [(28, 0.7, 74), (28.75, 0.22, 74), (29, 0.95, 74), (30, 1.9, 79)], 96)
play("timproll", b, [(28, 3.9, 43)], 98)
play("cym", b, [(16, 3, 51), (28, 4, 48)], 90)
march(b + 16, 4, 44, True)
# A3: full orchestra, home key
b = 80
play("tpt", b, MELODY, 112)
play("tpt2", b, THIRD_BELOW, 102)
play("vln", b, MELODY, 98)
play("vln2", b, THIRD_BELOW, 92)
play("horn", b, ANSWER, 98)
play("horn2", b, INNER, 92)
CHORDS_TO_A7 = CHORDS[:-1] + [
    (14, 2, 45, (57, 61, 64))
]  # last chord turns the held G into the seventh of A7
chords(b, v=84, ch=CHORDS_TO_A7, brass=True)
eighths(b, v=80, ch=CHORDS_TO_A7)
march(b, 4, 62, True)
play("cym", b, [(0, 4, 49), (8, 3, 49), (13.9, 2.1, 47)], 102)
play(
    "timp",
    b,
    [
        (0, 1, 48),
        (2, 0.5, 48),
        (3, 0.5, 53),
        (4, 0.8, 43),
        (8, 0.8, 45),
        (10, 0.8, 41),
        (12, 0.5, 43),
    ],
    104,
)
play("timproll", b, [(14, 1.9, 45)], 104)
play("picc", b, [(14.5, 0.24, 88), (14.75, 0.24, 90), (15, 0.24, 91)], 80)
# fix the counter-line under the new chord
drop("horn", b + 14, b + 16)
play("horn", b, [(14, 1, 69), (15, 1, 73)], 100)
drop("tpt2", b + 14, b + 16)
play("tpt2", b, [(14, 1.95, 64)], 100)
drop("vln2", b + 14, b + 16)
play("vln2", b, [(14, 1.95, 69)], 92)
drop("horn2", b + 14, b + 16)
play("horn2", b, [(14, 1.95, 61)], 92)
# A4: up a step, everything, violins on top, ballpark organ, bells
b = 96
k = 2
play("tpt", b, up(MELODY, k), 118)
play("tpt2", b, up(THIRD_BELOW, k), 108)
play("vln", b, [(s, d, (n + k + 12) if n + k + 12 <= 86 else n + k) for s, d, n in MELODY], 100)
play("vln2", b, up(MELODY, k), 98)
play("horn", b, up(ANSWER, k), 106)
play("horn2", b, up(MELODY, k - 12), 100)
chords(b, k, v=90, brass=True)
eighths(b, k=k, v=84)
march(b, 4, 70, True)
play("cym", b, [(0, 4, 49), (4, 3, 49), (8, 4, 49), (12, 3, 49)], 110)
play(
    "timp",
    b,
    [
        (0, 1, 50),
        (2, 0.5, 50),
        (3, 0.5, 43),
        (3.5, 0.5, 43),
        (4, 0.8, 45),
        (6, 0.5, 47),
        (8, 0.8, 47),
        (10, 0.8, 43),
        (12, 0.5, 45),
        (13, 0.5, 45),
        (14, 0.4, 45),
        (14.5, 0.4, 45),
        (15, 0.4, 45),
        (15.5, 0.4, 45),
    ],
    112,
)
play("glock", b, up(MELODY, k + 12), 92)
play(
    "picc",
    b,
    [(s, d, n + k + 12) for s, d, n in MELODY if n + k + 12 <= 91 and n + k + 12 >= 79],
    84,
)
ORGAN = []


def organ(b, ns):
    ORGAN.extend((b + s, d, n) for s, d, n in ns)


organ(b, up(MELODY, k))
organ(b, [(s, d * 0.93, n + k) for s, d, r, t in CHORDS for n in t])
# Ending: the first four notes once more, then B flat, C, home to D
b = 112
LAST_CALL = [(0, 0.9, 74), (1, 0.9, 78), (2, 0.9, 81), (3, 0.95, 83)]
LAST_CHORDS = [
    (0, 3, 38, (57, 62, 66)),
    (3, 1, 43, (59, 62, 67)),
    (4, 2, 46, (58, 62, 65)),
    (6, 2, 48, (60, 64, 67)),
    (8, 5, 50, (57, 62, 66)),
]
LAST_TRUMPET = [
    (4, 0.7, 82),
    (4.75, 0.22, 82),
    (5, 0.95, 82),
    (6, 0.7, 84),
    (6.75, 0.22, 84),
    (7, 0.95, 84),
    (8, 4.6, 81),
]
LAST_SECOND = [
    (4, 0.7, 77),
    (4.75, 0.22, 77),
    (5, 0.95, 77),
    (6, 0.7, 79),
    (6.75, 0.22, 79),
    (7, 0.95, 79),
    (8, 4.6, 78),
]
play("tpt", b, LAST_CALL + LAST_TRUMPET, 120)
play("tpt2", b, [(0, 0.9, 69), (1, 0.9, 74), (2, 0.9, 78), (3, 0.95, 79)] + LAST_SECOND, 112)
play(
    "vln",
    b,
    [(0, 0.9, 74), (1, 0.9, 78), (2, 0.9, 81), (3, 0.95, 83), (4, 2, 82), (6, 2, 84), (8, 4.8, 86)],
    104,
)
play("vln2", b, [(0, 2, 69), (2, 1, 78), (3, 1, 79), (4, 2, 77), (6, 2, 79), (8, 4.8, 81)], 100)
play(
    "horn",
    b,
    [(0, 2, 66), (2, 1, 69), (3, 1, 71), (4, 2, 70), (6, 2, 72), (8, 4.6, 69), (8, 4.6, 74)],
    112,
)
play("horn2", b, up(LAST_CALL, -12) + [(4, 2, 65), (6, 2, 67), (8, 4.6, 66)], 106)
chords(b, v=94, ch=LAST_CHORDS, brass=True)
eighths(b, ch=LAST_CHORDS[:4], v=86)
march(b, 2, 72, True)
play("cym", b, [(0, 3, 49), (4, 3, 49), (5.9, 2.1, 47), (8, 5, 49), (12.6, 5, 49)], 116)
play(
    "timp",
    b,
    [
        (0, 1, 50),
        (2, 0.5, 50),
        (3, 0.5, 43),
        (4, 0.8, 46),
        (4.75, 0.2, 46),
        (5, 0.8, 46),
        (6, 0.8, 48),
        (6.75, 0.2, 48),
        (7, 0.8, 48),
        (12.6, 3, 50),
    ],
    118,
)
play("timproll", b, [(8, 4.3, 50)], 108)
play("bd", b, [(8, 2, 36), (12.6, 3, 36)], 118)
play("glock", b, [(0, 1, 86), (1, 1, 90), (2, 1, 93), (3, 1, 95), (8, 3, 86), (8, 3, 93)], 92)
play("bell", b, [(8, 5, 74), (12.6, 4, 74)], 90)
organ(b, LAST_CALL + LAST_TRUMPET + [(s, d * 0.95, n) for s, d, r, t in LAST_CHORDS for n in t])
for p, ns in dict(
    tpt=[(12.6, 0.9, 81)],
    tpt2=[(12.6, 0.9, 78)],
    vln=[(12.8, 1.2, 86)],
    vln2=[(12.8, 1.2, 81)],
    horn=[(12.6, 1, 69), (12.6, 1, 74)],
    horn2=[(12.6, 1, 66)],
    tbn=[(12.6, 1, 57), (12.6, 1, 62)],
    tuba=[(12.6, 1, 38)],
    bass=[(12.8, 1.2, 38)],
    cello=[(12.8, 1.2, 50)],
    viola=[(12.8, 1.2, 62), (12.8, 1.2, 66)],
).items():
    play(p, b, ns, 118)
organ(b, [(12.6, 1, n) for n in (57, 62, 66, 74, 78, 81)])
END = 130

# ---- time map: slight broadening into the big entries, clear ritard at the end ----
grid = np.arange(0, END + 8, 0.25)
tempo = np.full(len(grid), BPM)


def slow(a, c, f):
    m = (grid >= a) & (grid < c)
    tempo[m] *= 1 - (1 - f) * (grid[m] - a) / (c - a)


slow(14, 16, 0.9)
slow(46, 48, 0.95)
tempo[(grid >= 48) & (grid < 76)] *= 0.95
slow(74, 80, 0.86)
slow(93, 96, 0.86)
tempo[(grid >= 96) & (grid < 112)] *= 0.97
tempo[grid >= 112] *= 0.93
slow(116, 120, 0.82)
tempo[grid >= 120] *= 0.85
seconds = np.concatenate([[0], np.cumsum(0.25 * 60 / tempo)])[:-1]
LEAD_IN = 0.6


def t_of(b):
    """Seconds from the start of the recording to a beat."""
    return np.interp(b, grid, seconds) + LEAD_IN
