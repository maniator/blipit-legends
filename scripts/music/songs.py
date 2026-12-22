"""Four walk-up songs and the TV break music, written for this project.

A note is (start beat, length in beats, MIDI pitch, strength).

usage: songs.py <VSCO-2-CE, branch SFZ> <black-and-green-guitars> <virtuosity_drums> <sfizz_render>
                <MuseScore_General_Full.sf3> <folder for the mp3 files>
"""

import subprocess
import sys

import numpy as np

from band import SR, Song, band

ORCHESTRA = sys.argv[1] + "/"
GUITAR = sys.argv[2] + "/Programs/04-green_twang.sfz"
GUITAR_SHORT = sys.argv[2] + "/Programs/05-green_staccato.sfz"
DRUMS = sys.argv[3] + "/Programs/01-basic-kit.sfz"
LEVEL = -20  # dB
# instruments of the MuseScore bank
PIANO, BRIGHT_PIANO, ROCK_ORGAN, UPRIGHT_BASS, FINGER_BASS, PICKED_BASS, TROMBONE = (
    0,
    1,
    18,
    32,
    33,
    34,
    57,
)


def rock():  # hard riff in E minor: guitars alone, then the band drops in
    s = Song(104, 10.6, 3)
    riff = [
        (0, 0.45, 40),
        (0.5, 0.2, 40),
        (0.75, 0.2, 40),
        (1, 0.45, 43),
        (1.5, 0.45, 45),
        (2, 0.2, 40),
        (2.25, 0.2, 40),
        (2.5, 0.45, 46),
        (3, 0.4, 45),
        (3.5, 0.4, 43),
    ]
    turn = [
        (0, 0.45, 40),
        (0.5, 0.2, 40),
        (0.75, 0.2, 40),
        (1, 0.45, 43),
        (1.5, 0.45, 45),
        (2, 0.9, 50),
        (3, 0.9, 47),
    ]
    seq = [(b + 4 * i, d, n) for i in range(4) for b, d, n in (riff if i % 2 == 0 else turn)] + [
        (16, 2, 40)
    ]

    def gtr(o):
        return [(b + k * 0.008, d, n + q, 112) for b, d, n in o for k, q in enumerate((0, 7, 12))]

    for pan in (-0.85, 0.85):
        s.add(
            s.drive(s.sfz(GUITAR, s.play(gtr(seq), 0.007)), 7), -6 if pan < 0 else -6.5, pan, 0.08
        )
    s.add(
        s.drive(
            s.sfz(
                GUITAR,
                s.play(
                    [
                        (b, d, n + 12, 100)
                        for b, d, n in [
                            (8, 0.7, 64),
                            (8.75, 0.7, 67),
                            (9.5, 0.45, 69),
                            (10, 1.9, 71),
                            (12, 0.7, 64),
                            (12.75, 0.7, 67),
                            (13.5, 0.4, 74),
                            (14, 0.9, 71),
                            (15, 0.9, 69),
                            (16, 2, 64),
                        ]
                    ],
                    0.01,
                ),
            ),
            10,
            1.2,
        ),
        -11,
        0.15,
        0.3,
    )
    s.add(
        s.bank(PICKED_BASS, s.play([(b, d, n - 12, 112) for b, d, n in seq if b >= 4], 0.005)),
        -6,
        0,
        0,
    )
    d = [(b, 0.3, 38, 60 + k * 5) for k, b in enumerate(np.arange(3, 4, 0.25))] + [
        (0, 0.3, 42, 70),
        (1, 0.3, 42, 70),
        (2, 0.3, 42, 70),
    ]
    for i in range(1, 4):
        o = 4 * i
        d += (
            [(o + b, 0.3, 36, 118) for b in (0, 0.75, 2, 2.5)]
            + [(o + b, 0.3, 40, 120) for b in (1, 3)]
            + [
                (o + b / 2, 0.3, 46 if b % 2 == 0 else 42, 96 if b % 2 == 0 else 80)
                for b in range(8)
            ]
        )
    d += [
        (4, 2, 49, 120),
        (12, 2, 49, 112),
        (16, 3, 49, 122),
        (16, 0.5, 36, 122),
        (15.5, 0.2, 41, 112),
        (15.75, 0.2, 41, 115),
        (15, 0.2, 48, 112),
        (15.25, 0.2, 48, 112),
    ]
    s.add(s.sfz(DRUMS, s.play(d, 0.004)), -3.5, None, 0.22)
    return s.done()


def hiphop():  # half-time drums, 808 bass, big brass and strings stabs
    s = Song(84, 11.6, 5)
    st = [
        (0, 0.4),
        (0.75, 0.4),
        (1.5, 0.9),
        (4, 0.4),
        (4.75, 0.4),
        (5.5, 0.9),
        (8, 0.4),
        (8.75, 0.4),
        (9.5, 0.9),
        (12, 0.4),
        (12.75, 0.4),
        (13.5, 0.4),
        (14, 0.4),
        (14.5, 0.9),
    ]
    rt = {0: 0, 4: -4, 8: -7, 12: -5}

    def stab(base):
        return [(b, d, x + rt[int(b // 4) * 4], 118) for b, d in st for x in base]

    s.add(s.sfz(ORCHESTRA + "FHornStac.sfz", s.play(stab((60,)), 0.006)), -8, -0.35, 0.4)
    s.add(s.sfz(ORCHESTRA + "TrumpetStac.sfz", s.play(stab((72, 79)), 0.006)), -7, 0.3, 0.35)
    s.add(s.sfz(ORCHESTRA + "TromboneStac.sfz", s.play(stab((48, 55)), 0.006)), -7, 0.1, 0.35)
    s.add(
        s.sfz(
            ORCHESTRA + "ViolinEnsSpic.sfz",
            s.play(
                [
                    (
                        b / 2,
                        0.4,
                        (72, 76 if b // 8 == 1 else 75, 79, 76 if b // 8 == 1 else 75)[b % 4]
                        + rt[(b // 8) * 4],
                        92,
                    )
                    for b in range(32)
                ],
                0.005,
            ),
        ),
        -14,
        -0.4,
        0.35,
    )
    s.add(
        s.bank(
            BRIGHT_PIANO,
            s.play(
                [
                    (b, 3.9, x + rt[b], 78)
                    for b in (0, 4, 8, 12)
                    for x in (60, 63 if b != 4 else 64, 67)
                ],
                0.01,
            ),
        ),
        -15,
        0.2,
        0.3,
    )
    y = np.zeros(s.N)
    for b, d, q in [
        (0, 1.4, 36),
        (1.5, 1, 36),
        (2.75, 1, 36),
        (4, 1.4, 32),
        (5.5, 1, 32),
        (6.75, 1, 32),
        (8, 1.4, 29),
        (9.5, 1, 29),
        (10.75, 1, 29),
        (12, 1.4, 31),
        (13.5, 1, 31),
        (14.5, 1.4, 31),
    ]:
        a = int((b * s.spb + 0.05) * SR)
        L = min(int(d * s.spb * SR), s.N - a)
        t = np.arange(L) / SR
        f = 440 * 2 ** ((q + 12 - 69) / 12)
        ph = 2 * np.pi * np.cumsum(f * (1 + 2.2 * np.exp(-t / 0.018))) / SR
        y[a : a + L] += (
            np.tanh(np.sin(ph) * 2.2) * np.exp(-t / 1.1) * np.minimum(1, (L - np.arange(L)) / 600)
        )
    s.add(np.stack([y, y], 1), -4, 0, 0)
    d = []
    for i in range(4):
        o = 4 * i
        d += (
            [(o + b, 0.3, 36, 120) for b in (0, 1.5, 2.75)]
            + [(o + b, 0.3, 40, 118) for b in (1, 3)]
            + [(o + b / 4, 0.1, 42, (88, 55, 72, 55)[b % 4]) for b in range(16)]
        )
        if i % 2:
            d += [(o + 3.5 + k / 12, 0.05, 42, 60 + k * 6) for k in range(6)]
    d += [(0, 3, 49, 112), (8, 3, 49, 108)]
    s.add(s.sfz(DRUMS, s.play(d, 0.004)), -6, None, 0.12)
    r = np.random.default_rng(1)
    c = np.zeros(s.N)
    for b in np.r_[1:16:2]:
        for k in (0, 0.011, 0.021, 0.03):
            a = int((b * s.spb + 0.05 + k) * SR)
            L = int(0.14 * SR)
            e = np.exp(-np.arange(L) / SR / (0.007 if k < 0.03 else 0.045))
            c[a : a + L] += (r.normal(size=L) * e)[: max(0, s.N - a)]
    s.add(np.stack([band(900, 3500, c)] * 2, 1), -13, None, 0.35)
    return s.done()


def salsa():  # salsa: montuno piano, congas, timbales, two trumpets
    s = Song(190, 10.4, 7)
    A, Dm, E7 = (57, (57, 60, 64)), (50, (57, 62, 65)), (52, (56, 59, 64))
    ch = [A, E7, A, Dm, E7, A, A, E7, A]
    pn = []
    for i in range(8):
        _, t = ch[i]
        a, b, c = t
        for q, (bt, x) in enumerate(
            [(0, a), (0.5, b), (1, c), (1.5, a + 12), (2.5, c), (3, b), (3.5, a + 12)]
        ):
            pn += (
                [(i * 4 + bt, 0.42, x + 12, 100), (i * 4 + bt, 0.42, x, 92)]
                if x in (a, a + 12)
                else [(i * 4 + bt, 0.42, x + 12, 88)]
            )
    s.add(s.bank(PIANO, s.play(pn, 0.006)), -8, -0.3, 0.12)
    s.add(
        s.bank(
            UPRIGHT_BASS,
            s.play(
                [
                    (i * 4 + b, d, (ch[i][0] - 12 + q) if b < 3 else ch[i + 1][0] - 12, 108)
                    for i in range(8)
                    for b, d, q in ((1.5, 1.3, 7), (3, 2.3, 0))
                ]
                + [(0, 1.3, 45, 110)],
                0.006,
            ),
        ),
        -6,
        0,
        0.03,
    )
    tp = [
        (8, 0.4, 76),
        (8.5, 0.4, 76),
        (9.5, 0.4, 76),
        (10.5, 1.4, 81),
        (12.5, 0.4, 81),
        (13, 0.4, 79),
        (13.5, 0.4, 77),
        (14.5, 1.4, 74),
        (16.5, 0.4, 76),
        (17, 0.4, 74),
        (17.5, 0.4, 71),
        (18.5, 1.4, 76),
        (20.5, 0.4, 76),
        (21, 0.4, 74),
        (21.5, 0.4, 72),
        (22, 1.8, 69),
        (24, 0.4, 76),
        (24.5, 0.4, 76),
        (25.5, 0.4, 76),
        (26.5, 1.4, 81),
        (28, 0.4, 84),
        (28.5, 0.4, 83),
        (29, 0.4, 81),
        (29.5, 0.4, 79),
        (30, 0.4, 80),
        (30.5, 0.4, 83),
        (31, 0.5, 80),
        (32, 0.6, 81),
    ]
    tp2 = [
        (
            b,
            d,
            max(
                q + 12 * o for q in ch[int(b // 4)][1] for o in range(-1, 4) if q + 12 * o <= n - 3
            ),
        )
        for b, d, n in tp
    ]
    s.add(
        s.sfz(ORCHESTRA + "TrumpetSus.sfz", s.play([(b, d, n, 112) for b, d, n in tp], 0.006)),
        -7,
        0.25,
        0.25,
    )
    s.add(
        s.sfz(ORCHESTRA + "TrumpetSus.sfz", s.play([(b, d, n, 104) for b, d, n in tp2], 0.008)),
        -10,
        0.4,
        0.25,
    )
    s.add(s.bank(TROMBONE, s.play([(b, d, n - 12, 104) for b, d, n in tp], 0.008)), -12, 0.5, 0.25)
    d = []
    for i in range(8):
        o = i * 4
        d += [
            (
                o + b,
                0.2,
                62 if b not in (3, 3.5) else 63,
                (80, 45, 96, 50, 70, 45, 112, 110)[int(b * 2)],
            )
            for b in np.arange(0, 4, 0.5)
        ]
        if i >= 2:
            d += [
                (o + b, 0.2, 56, v)
                for b, v in ((0, 112), (1, 80), (1.5, 72), (2, 104), (3, 80), (3.5, 72))
            ]
        d += [(o + b / 2, 0.1, 70, 62 + (b % 2 == 0) * 18) for b in range(8)]
        d += [(o + b, 0.2, 75, 104) for b in ((0, 1.5, 3) if i % 2 == 0 else (1, 2))]
    d += [
        (b, 0.1, 48 if k % 2 else 50, 96 + k * 2) for k, b in enumerate(np.arange(6, 8, 0.25))
    ] + [(8, 2, 49, 104), (24, 2, 49, 104), (32, 2, 49, 112), (32, 0.4, 36, 115)]
    s.add(s.sfz(DRUMS, s.play(d, 0.005)), -6, None, 0.15)
    return s.done()


def blues():  # roadhouse blues-rock in A: twang lead, shuffle, organ
    s = Song(126, 10.9, 9)
    sw = lambda b: (b // 1) + (2 / 3 if b % 1 == 0.5 else b % 1)
    prog = [45, 45, 50, 45, 52, 45]
    ld = [
        (0, 0.6, 57),
        (0.5, 0.3, 60),
        (1, 0.6, 61),
        (1.5, 0.3, 64),
        (2, 0.6, 66),
        (2.5, 0.3, 64),
        (3, 0.9, 61),
        (4, 0.6, 57),
        (4.5, 0.3, 60),
        (5, 0.6, 61),
        (5.5, 0.3, 64),
        (6, 1.6, 69),
        (8, 0.6, 62),
        (8.5, 0.3, 65),
        (9, 0.6, 66),
        (9.5, 0.3, 69),
        (10, 0.6, 71),
        (10.5, 0.3, 69),
        (11, 0.9, 66),
        (12, 0.6, 57),
        (12.5, 0.3, 60),
        (13, 0.6, 61),
        (13.5, 0.3, 64),
        (14, 1.6, 64),
        (16, 0.6, 64),
        (16.5, 0.3, 67),
        (17, 0.6, 68),
        (17.5, 0.3, 71),
        (18, 0.6, 73),
        (18.5, 0.3, 71),
        (19, 0.9, 68),
        (20, 0.6, 69),
        (20.5, 0.3, 64),
    ]
    e = s.play(
        [(sw(b), d, n, 112) for b, d, n in ld]
        + [(21, 1.8, 45, 112), (21, 1.8, 52, 112), (21, 1.8, 57, 112), (21, 1.8, 61, 112)],
        0.008,
    )
    s.add(s.drive(s.sfz(GUITAR, e), 3.2, 1.25), -6, -0.2, 0.25)
    rh = [
        (i * 4 + sw(b), 0.45, r + q, 100)
        for i, r in enumerate(prog[:5])
        for b in np.arange(0, 4, 0.5)
        for q in (0, 7 if int(b) % 2 == 0 else 9)
    ]
    s.add(s.drive(s.sfz(GUITAR_SHORT, s.play(rh, 0.007)), 7), -10, 0.65, 0.1)
    s.add(
        s.bank(
            FINGER_BASS,
            s.play(
                [
                    (i * 4 + b, 0.85, r - 12 + q, 108)
                    for i, r in enumerate(prog[:5])
                    for b, q in enumerate((0, 4, 7, 9))
                ]
                + [(20, 0.9, 40, 110), (21, 1.8, 33, 112)],
                0.005,
            ),
        ),
        -5.5,
        0,
        0.02,
    )
    s.add(
        s.bank(
            ROCK_ORGAN,
            s.play(
                [(i * 4, 3.9, r + q + 12, 84) for i, r in enumerate(prog[:5]) for q in (4, 7, 10)]
                + [(21, 1.8, 57 + q, 96) for q in (4, 7, 10)],
                0.008,
            ),
        ),
        -13,
        0.35,
        0.25,
    )
    d = []
    for i in range(5):
        o = i * 4
        d += (
            [(o + b, 0.3, 36, 112) for b in (0, 2)]
            + [(o + sw(1.5), 0.2, 36, 84), (o + 1, 0.3, 40, 114), (o + 3, 0.3, 40, 116)]
            + [
                (o + sw(b), 0.2, 51 if i > 1 else 42, 92 if b % 1 == 0 else 66)
                for b in np.arange(0, 4, 0.5)
            ]
        )
    d += [
        (0, 2, 49, 112),
        (8, 2, 49, 104),
        (16, 2, 49, 108),
        (20, 0.2, 38, 100),
        (20 + 1 / 3, 0.2, 38, 104),
        (20 + 2 / 3, 0.2, 38, 110),
        (21, 3, 49, 120),
        (21, 0.4, 36, 120),
    ]
    s.add(s.sfz(DRUMS, s.play(d, 0.004)), -4, None, 0.2)
    return s.done()


def tv_break():  # the main theme's first line, for going in and out of breaks
    s = Song(126, 7.4, 11)
    mel = [
        (0, 0.9, 72),
        (1, 0.9, 76),
        (2, 0.9, 79),
        (3, 0.95, 81),
        (4, 0.47, 79),
        (4.5, 0.47, 76),
        (5, 0.95, 74),
        (6, 0.6, 72),
        (6.75, 0.25, 72),
        (7, 0.9, 74),
        (8, 3.2, 76),
    ]
    har = [
        (0, 0.9, 67),
        (1, 0.9, 72),
        (2, 0.9, 76),
        (3, 0.95, 77),
        (4, 0.47, 76),
        (4.5, 0.47, 72),
        (5, 0.95, 71),
        (6, 0.6, 69),
        (6.75, 0.25, 69),
        (7, 0.9, 71),
        (8, 3.2, 72),
    ]
    ch = [
        (0, 3, 48, (55, 60, 64)),
        (3, 1, 53, (57, 60, 65)),
        (4, 1, 55, (55, 60, 64)),
        (5, 1, 43, (55, 59, 62)),
        (6, 1, 45, (57, 60, 64)),
        (7, 1, 43, (55, 59, 62)),
        (8, 3.2, 48, (55, 60, 64)),
    ]
    pv = lambda o, v: [(b, d, n + o, v) for b, d, n in mel]
    s.add(s.sfz(ORCHESTRA + "TrumpetSus.sfz", s.play(pv(0, 114), 0.006)), -5, 0.15, 0.3)
    s.add(
        s.sfz(ORCHESTRA + "TrumpetSus.sfz", s.play([(b, d, n, 106) for b, d, n in har], 0.008)),
        -9,
        0.35,
        0.3,
    )
    s.add(
        s.sfz(ORCHESTRA + "FHornSus.sfz", s.play(pv(-12, 108) + [(8, 3.2, 67, 104)], 0.008)),
        -9,
        -0.35,
        0.4,
    )
    s.add(
        s.sfz(
            ORCHESTRA + "ViolinEnsSusVib.sfz",
            s.play(
                [(max(0, b - 0.12), d, n + (12 if n <= 74 else 0), 104) for b, d, n in mel], 0.008
            ),
        ),
        -8,
        -0.5,
        0.35,
    )
    s.add(
        s.sfz(
            ORCHESTRA + "TromboneSus.sfz",
            s.play([(b, d * 0.95, x, 108) for b, d, r, t in ch for x in t[:2]], 0.006),
        ),
        -10,
        0.4,
        0.3,
    )
    s.add(
        s.sfz(
            ORCHESTRA + "CelloEnsSpic.sfz",
            s.play(
                [
                    (b / 2, 0.3, next(r for o, d, r, t in ch if o <= b / 2 < o + d), 100)
                    for b in range(16)
                ],
                0.005,
            ),
        ),
        -12,
        0.3,
        0.3,
    )
    root = lambda b: next(r for o, d, r, t in ch if o <= b < o + d)
    s.add(
        s.bank(
            FINGER_BASS,
            s.play(
                [
                    (b / 2, 0.42, root(b / 2) - (12 if root(b / 2) > 45 else 0), 108)
                    for b in range(16)
                ]
                + [(8, 3, 36, 114)],
                0.004,
            ),
        ),
        -7,
        0,
        0.03,
    )
    for pan in (-0.8, 0.8):
        s.add(
            s.drive(
                s.sfz(
                    GUITAR,
                    s.play(
                        [
                            (b + k * 0.006, d * 0.95, x, 108)
                            for b, d, r, t in ch
                            for k, x in enumerate(
                                (r if r < 50 else r - 12, (r if r < 50 else r - 12) + 7)
                            )
                        ],
                        0.006,
                    ),
                ),
                6,
            ),
            -13,
            pan,
            0.1,
        )
    d = (
        [(b, 0.3, 36, 114) for b in (0, 1.5, 2, 3.5, 4, 5.5, 6)]
        + [(b, 0.3, 40, 116) for b in (1, 3, 5)]
        + [(b / 2, 0.2, 42, 96 if b % 2 == 0 else 70) for b in range(13)]
        + [
            (0, 2, 49, 116),
            (6.5, 0.2, 38, 96),
            (6.75, 0.2, 38, 100),
            (7, 0.2, 48, 110),
            (7.25, 0.2, 48, 110),
            (7.5, 0.2, 41, 114),
            (7.75, 0.2, 41, 116),
            (8, 3, 49, 122),
            (8, 0.4, 36, 122),
        ]
    )
    s.add(s.sfz(DRUMS, s.play(d, 0.004)), -6, None, 0.2)
    s.add(
        s.sfz(
            ORCHESTRA + "Timpani.sfz",
            s.play(
                [
                    (0, 1, 48, 112),
                    (4, 0.5, 43, 104),
                    (7, 0.4, 43, 112),
                    (7.5, 0.4, 43, 114),
                    (8, 2, 48, 122),
                ],
                0.004,
            ),
        ),
        -9,
        0,
        0.35,
    )
    return s.done()


def save(name, x, channels):
    """An even level for every song, with room left above the loudest hit."""
    x = x * 10 ** (LEVEL / 20) / np.sqrt((x**2).mean())
    assert abs(x).max() < 0.9, f"{name} is too loud"
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", "-"]
        + ["-ac", str(channels), "-map_metadata", "-1", "-c:a", "libmp3lame"]
        + ["-b:a", f"{48 * channels + 16}k", f"{sys.argv[6]}/{name}.mp3"],
        input=x.astype("<f4").tobytes(),
        check=True,
    )


if __name__ == "__main__":
    # The ballpark plays walk-up songs through one set of loudspeakers, so they are mono.
    save("walkup_rock", rock(), 1)
    save("walkup_hiphop", hiphop(), 1)
    save("walkup_salsa", salsa(), 1)
    save("walkup_blues", blues(), 1)
    save("tv_break", tv_break(), 2)
