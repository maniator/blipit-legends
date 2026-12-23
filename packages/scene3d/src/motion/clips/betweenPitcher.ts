import { hand } from "../arms";
import { pin, styled } from "../clip";
import { COME_SET, CROUCHED, gesture, repeat, STANDING } from "./neutral";
import type { ClipBuilder } from "./shared";
import { gatherL, gatherR, STAND, standArmR } from "./shared";

/**
 * Works the ball over with both hands at the belt, looking down and then in at the hitter. The ball
 * leaves the glove at `touch` and is back in it at `release`, before the hands part.
 */
export const pitchRub: ClipBuilder = ({ style }) => {
  const turns = 6;
  const beat = 0.34;
  const low = styled(style, -0.3, -0.22);
  return gesture({
    from: STANDING,
    duration: 3.6,
    markers: { touch: 0.55, release: 2.6 },
    chest: [
      [0.6, 0, 10, 0],
      [2.6, 0, 9, 0],
    ],
    look: [
      [0.5, 0.1, 0.4, 1.6],
      [2.2, 0, 0.5, 1.7],
      [2.9, 0, 1.2, 16],
    ],
    armL: repeat(turns, (i) => [
      [
        0.55 + i * beat,
        hand("l", [-0.12, low + (i % 2) * 0.03, 0.28], {
          elbow: [0.7, -0.7, -0.1],
          turn: 25 + (i % 2) * 25,
          flex: 20,
        }),
      ],
    ]),
    armR: repeat(turns, (i) => [
      [
        0.55 + i * beat,
        hand("r", [-0.09 - (i % 2) * 0.03, low + 0.03, 0.27 + (i % 2) * 0.03], {
          elbow: [0.7, -0.7, -0.1],
          turn: 60 - (i % 2) * 45,
          flex: 30,
        }),
      ],
    ]),
  });
};

/** Where the rosin bag lies, right of the pitcher's feet. */
export const ROSIN_SPOT = [-0.3, 0, 0.42] as const;

/** Down for the bag (`touch`), two tosses in the palm, drops it (`release`) and claps off dust. */
export const pitchRosin: ClipBuilder = () => {
  const down = { elbow: [0.6, -0.3, -0.7] as const, turn: 30, flex: 10 };
  const palmUp = (y: number) =>
    hand("r", [0.0, -0.3 + y, 0.34], { elbow: [0.4, -0.9, -0.2], turn: -80, flex: 10 });
  return gesture({
    from: STANDING,
    duration: 5,
    markers: { touch: 1.0, release: 3.0 },
    pelvis: [
      [0.35, -0.02, 0.92, -0.04],
      [0.95, -0.04, 0.5, -0.16],
      [1.15, -0.04, 0.5, -0.16],
      [1.85, 0, 0.98, -0.01],
    ],
    hips: [
      [0.95, -8, 34, 0],
      [1.15, -8, 34, 0],
      [1.8, 0, 4, 0],
    ],
    chest: [
      [0.95, -4, 28, -6],
      [1.15, -4, 28, -6],
      [1.8, 0, 6, 0],
      [3.6, 0, 6, 0],
    ],
    look: [
      [0.5, -0.4, 0, 1.1],
      [1.15, -0.4, 0, 1],
      [1.9, -0.2, 0.7, 1.4],
      [2.9, -0.3, 0.5, 1.4],
      [3.7, 0, 1, 14],
    ],
    footL: [
      [0.3, ...STAND.footL],
      [0.55, 0.17, 0.05, 0.24, 10, 8],
      [0.75, 0.18, 0, 0.3, 10, 0],
      [1.6, 0.18, 0, 0.3, 10, 0],
      [1.8, 0.16, 0.05, 0.2, 12, 8],
      [1.98, ...STAND.footL],
    ],
    footR: [
      [0.55, ...STAND.footR],
      [0.95, ...STAND.footR.slice(0, 4), 42],
      [1.15, ...STAND.footR.slice(0, 4), 42],
      [1.7, ...STAND.footR],
    ],
    armL: [
      [0.95, pin("l", [0.2, 0.6, 0.22], { elbow: [0.9, 0, -0.4], turn: 60, flex: 10 })],
      [1.15, pin("l", [0.2, 0.6, 0.22], { elbow: [0.9, 0, -0.4], turn: 60, flex: 10 })],
      [1.9, hand("l", [0.06, -0.38, 0.2], { turn: 20 })],
      [3.3, hand("l", [0.06, -0.38, 0.2], { turn: 20 })],
    ],
    armR: [
      [0.98, pin("r", [ROSIN_SPOT[0], 0.17, ROSIN_SPOT[2] - 0.05], down)],
      [1.12, pin("r", [ROSIN_SPOT[0], 0.17, ROSIN_SPOT[2] - 0.05], down)],
      [1.85, palmUp(0)],
      [2.0, palmUp(0.06)],
      [2.2, palmUp(-0.02)],
      [2.36, palmUp(0.06)],
      [2.56, palmUp(-0.02)],
      [3.0, hand("r", [0.1, -0.42, 0.24], { turn: 60, flex: 5 })],
      [3.45, hand("r", [0.12, -0.44, 0.14], { elbow: [0.7, -0.2, -0.8], turn: 45, flex: 10 })],
      [3.7, hand("r", [0.1, -0.48, 0.08], { elbow: [0.6, -0.2, -0.9], turn: 45, flex: 10 })],
      [3.95, hand("r", [0.12, -0.44, 0.14], { elbow: [0.7, -0.2, -0.8], turn: 45, flex: 10 })],
    ],
    gripR: [
      [0.8, 0.1],
      [1.1, 0.7],
      [1.8, 0.5],
      [2.9, 0.6],
      [3.05, 0.1],
      [3.5, 0.2],
    ],
  });
};

/** Seconds from one shake of the head to the next, in which he is given another sign. */
export const SHAKES_EVERY = 1.05;

/** Bent at the waist for the sign: glove with the ball on the knee, bare hand behind the back. */
const signs = (shakes: number, side: number, longer = 0): ReturnType<ClipBuilder> => {
  const read = 1.0 + longer;
  const shake = 0.24;
  const agreed = read + shakes * SHAKES_EVERY + 0.35;
  const go = agreed + 0.75;
  const lean = { pelvis: [0, 0.93, -0.13], hips: [-6, 36, 0], chest: [0, 10, 0] };
  const glove = pin("l", [0.2, 0.68, 0.2], { elbow: [0.9, 0, -0.5], turn: 50, flex: 10 });
  const hidden = hand("r", [-0.08, -0.46, -0.14], { elbow: [1, -0.5, 0.3], turn: 100 });
  return gesture({
    from: STANDING,
    to: COME_SET,
    duration: go + 1.45,
    markers: { call: agreed },
    pelvis: [
      [0.7, ...lean.pelvis],
      [go, ...lean.pelvis],
      [go + 0.5, 0, 0.97, 0.02],
    ],
    hips: [
      [0.7, ...lean.hips],
      [go, ...lean.hips],
      [go + 0.45, -40, 10, 0],
      [go + 0.95, -86, 4, 0],
    ],
    chest: [
      [0.75, ...lean.chest],
      [go, ...lean.chest],
      [go + 0.5, -4, 6, 0],
    ],
    look: [
      [0.6, 0, 0.7, 14],
      [read, 0, 0.7, 14],
      ...repeat(shakes, (i) => [
        [read + 0.25 + i * SHAKES_EVERY, side * 4, 0.7, 13],
        [read + 0.25 + shake + i * SHAKES_EVERY, -side * 4, 0.7, 13],
        [read + 0.25 + shake * 2 + i * SHAKES_EVERY, side * 1.5, 0.7, 14],
        [read + 0.25 + shake * 3 + i * SHAKES_EVERY, 0, 0.7, 14],
      ]),
      [agreed + 0.1, 0, 0.7, 14],
      [agreed + 0.28, 0, -2.2, 12],
      [agreed + 0.5, 0, 0.8, 14],
      [go + 0.3, 0, 0.8, 16],
    ],
    footL: [
      [go, ...STAND.footL],
      [go + 0.34, ...STAND.footL],
      [go + 0.6, 0.06, 0.07, 0.26, -36, 14],
      [go + 0.86, ...COME_SET.footL],
    ],
    footR: [
      [go, ...STAND.footR],
      [go + 0.16, -0.12, 0.04, 0.05, -45, 6],
      [go + 0.32, ...COME_SET.footR],
    ],
    armL: [
      [0.75, glove],
      [go, glove],
      [go + 0.45, hand("l", [0.0, -0.36, 0.26], { elbow: [0.7, -0.7, -0.1], turn: 15, flex: 15 })],
    ],
    armR: [
      [0.75, hidden],
      [go, hidden],
      [go + 0.35, standArmR],
      [go + 0.7, hand("r", [0.02, -0.38, 0.2], { elbow: [0.7, -0.6, -0.3], turn: 15, flex: 15 })],
    ],
  });
};
export const pitchSignNod: ClipBuilder = ({ reads }) => signs(0, 1, reads);
export const pitchSignShake: ClipBuilder = ({ style }) =>
  signs(style > 0.6 ? 2 : 1, style > 0.3 ? 1 : -1);

/** Seconds from the start of the catcher's signs until the hand is where the first can be given. */
export const SIGNS_FROM = 0.65;
/** Seconds from the end of the last sign until the hand is out of the way again. */
export const SIGNS_AWAY = 0.95;

/** One to four fingers down between the thighs, the mitt screening them from the bases. */
export const catcherSigns: ClipBuilder = ({ style, signs: given }) => {
  const shown = given ?? [
    { at: SIGNS_FROM, fingers: 1 + Math.round(style * 2), shown: 0.45 },
    { at: SIGNS_FROM + 0.55, fingers: 2, shown: 0.45 },
  ];
  const between = (dy: number) =>
    pin("r", [-0.07, 0.46 + dy, 0.17], { elbow: [0.8, 0.8, 0.1], turn: -15, flex: 5 });
  // From beside the shin the hand goes round the knee and over the thigh, not through them.
  const round = pin("r", [-0.56, 0.52, 0], { elbow: [0.9, 0, -0.5], turn: 25, flex: 8 });
  const over = pin("r", [-0.36, 0.7, 0.18], { elbow: [0.9, 0.1, -0.4], turn: 40, flex: 5 });
  const screen = pin("l", [0.36, 0.52, 0.42], { elbow: [0.9, 0.1, 0], turn: 10, flex: 5 });
  const final = shown[shown.length - 1];
  const last = final.at + final.shown;
  const out = (count: number, tips = 0): number[] =>
    [1, 2, 3, 4].map((finger) => (finger <= count ? 1 - (finger > 2 ? tips : 0) : 0));
  return gesture({
    from: CROUCHED,
    duration: last + SIGNS_AWAY,
    chest: [
      [0.5, 0, 14, 0],
      [last, 0, 14, 0],
    ],
    look: [
      [0.3, 4, 1.3, 14],
      [0.9, 0, 1.5, 18],
    ],
    armL: [
      [0.5, screen],
      [last + 0.1, screen],
    ],
    armR: [
      [0.18, round],
      [0.36, over],
      ...shown.flatMap(({ at, shown: seconds }): [number, ReturnType<typeof between>][] => [
        [at - 0.05, between(0.02)],
        [at + 0.1, between(0)],
        [at + seconds, between(0)],
      ]),
      [last + 0.3, over],
      [last + 0.55, round],
    ],
    gripR: [
      [0.5, 1],
      [last + 0.1, 1],
      [last + 0.3, 0.8],
    ],
    fingersR: [
      [0, 0, 0, 0, 0],
      // A fist between two signs, so that the same one twice counts as two.
      ...shown.flatMap(({ at, fingers, shown: seconds }) => [
        [at - 0.06, 0, 0, 0, 0],
        [at + 0.06, ...out(fingers)],
        // Four fingers wiggle, to be told from three.
        ...(fingers === 4 && seconds > 0.35
          ? [
              [at + 0.15, ...out(4, 0.45)],
              [at + 0.24, ...out(4)],
            ]
          : []),
        [at + seconds - 0.06, ...out(fingers)],
        [at + seconds, 0, 0, 0, 0],
      ]),
    ],
  });
};

export const catcherRise: ClipBuilder = () =>
  gesture({
    from: CROUCHED,
    to: STANDING,
    duration: 1.3,
    pelvis: [
      [0.15, 0, 0.5, -0.27],
      [0.75, 0.02, 0.94, -0.04],
    ],
    hips: [
      [0.25, 0, 34, 0],
      [0.7, 0, 14, 0],
    ],
    chest: [[0.3, 0, 14, 0]],
    footL: [
      [0.5, ...CROUCHED.footL],
      [0.68, 0.28, 0.05, 0.12, 20, 10],
      [0.84, ...STAND.footL],
    ],
    footR: [
      [0.5, ...CROUCHED.footR],
      [0.82, -0.42, 0, 0.02, -34, 14],
      [1.0, -0.28, 0.05, 0.04, -22, 10],
      [1.16, ...STAND.footR],
    ],
  });

export const catcherSquat: ClipBuilder = () =>
  gesture({
    from: STANDING,
    to: CROUCHED,
    duration: 1.5,
    pelvis: [
      [0.4, 0, 0.95, -0.03],
      [1.2, 0, 0.47, -0.29],
    ],
    hips: [[0.75, 0, 34, 0]],
    chest: [[0.75, 0, 14, 0]],
    footL: [
      [0.1, ...STAND.footL],
      [0.25, 0.3, 0.05, 0.12, 24, 8],
      [0.42, 0.42, 0, 0.1, 34, 0],
      [0.75, 0.42, 0, 0.1, 34, 4],
    ],
    footR: [
      [0.4, ...STAND.footR],
      [0.57, -0.3, 0.05, 0.06, -26, 8],
      [0.74, -0.42, 0, 0.02, -36, 0],
      [0.9, -0.42, 0, 0.02, -36, 4],
    ],
  });

/** Up in front of the plate, pointing the infield where to play. */
export const catcherPoint: ClipBuilder = ({ style }) => {
  const s = style > 0.5 ? 1 : -1;
  const point = (x: number) =>
    hand("r", [x, 0.02, 0.42], { elbow: [0.6, -0.7, -0.2], turn: 60, flex: 0 });
  const [first, second] = s > 0 ? [point(0.26), point(-0.24)] : [point(-0.24), point(0.26)];
  return gesture({
    from: STANDING,
    duration: 3.4,
    chest: [
      [0.5, -s * 14, 2, 0],
      [1.2, -s * 14, 2, 0],
      [1.8, s * 14, 2, 0],
      [2.5, s * 14, 2, 0],
    ],
    look: [
      [0.5, -s * 9, 1.4, 14],
      [1.2, -s * 9, 1.4, 14],
      [1.8, s * 9, 1.4, 14],
      [2.5, s * 9, 1.4, 14],
    ],
    armR: [
      [0.55, first],
      [0.8, hand("r", [first.at[0] * -0.7, -0.08, 0.3], { elbow: [0.6, -0.7, -0.2], turn: 60 })],
      [1.05, first],
      [1.8, second],
      [2.45, second],
    ],
    gripR: [
      [0.5, 0.35],
      [2.5, 0.35],
    ],
  });
};

/** A word on the mound behind a glove. */
export const moundTalk: ClipBuilder = ({ style }) => {
  const s = style > 0.5 ? 1 : -1;
  const cover = pin("l", [0.1, 1.44, 0.24], { elbow: [0.7, -0.7, 0.1], turn: 25, flex: 15 });
  return gesture({
    from: STANDING,
    duration: 6,
    pelvis: [
      [1.5, 0.04 * s, 0.985, 0],
      [4, -0.03 * s, 0.985, 0],
    ],
    hips: [
      [1.5, 0, 2, 2 * s],
      [4, 0, 2, -2 * s],
    ],
    chest: [
      [1, 0, 5, 0],
      [4.8, 0, 5, 0],
    ],
    look: [
      [0.6, 0, 1.6, 2.2],
      [1.6, 0, 1.4, 2.2],
      [1.9, 0, 1.7, 2.2],
      [3.1, 0.3 * s, 1.5, 2.2],
      [3.4, 0.3 * s, 1.35, 2.2],
      [3.7, 0, 1.6, 2.2],
      [5.2, 0, 1.6, 2.4],
    ],
    armL: [
      [0.8, cover],
      [4.6, cover],
    ],
    armR: [
      [1.4, hand("r", [0.12, -0.44, 0.14], { turn: 20 })],
      [2.0, hand("r", [0.06, -0.24, 0.32], { elbow: [0.5, -0.9, -0.2], turn: -40 })],
      [2.5, hand("r", [0.1, -0.28, 0.3], { elbow: [0.5, -0.9, -0.2], turn: -20 })],
      [3.0, hand("r", [0.02, -0.22, 0.34], { elbow: [0.5, -0.9, -0.2], turn: -45 })],
      [3.8, hand("r", [0.12, -0.44, 0.14], { turn: 20 })],
    ],
  });
};

/** Gathered with the ball in the glove, as a warm-up throw begins. */
export const GATHERED = { ...STANDING, armL: gatherL, armR: gatherR };
