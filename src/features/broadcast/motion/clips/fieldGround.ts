/** Right-handed fielders: glove on the left (+x), the ball and the throw ahead (+z). */
import { hand } from "../arms";
import { pin } from "../clip";
import {
  mixMoment,
  type PlayedKeys,
  playTake,
  recordedEvents,
  recordedMoment,
  rise,
  throwingWrist,
} from "../recorded/fielding";
import type { ClipBuilder } from "./shared";
import {
  at,
  BALL_LOOK,
  DROP,
  GATHER,
  gatherL,
  gatherR,
  heldReady,
  key,
  READY,
  readyArmL,
  readyArmR,
  STAND,
  still,
  stillArm,
} from "./shared";
import { throwArms, throwBody } from "./throwing";

export const fieldReady: ClipBuilder = ({ style }) => ({
  ...heldReady(style, 0.6),
  pelvis: still(READY.pelvis),
  hips: still(READY.hips),
  chest: still(READY.chest),
  look: still(BALL_LOOK),
  armL: stillArm(readyArmL),
  armR: stillArm(readyArmR),
  footL: still(READY.footL),
  footR: still(READY.footR),
  waves: [{ on: "pelvis", at: 1, size: 0.01, cycles: 5, phase: 0.4 }],
});

const STEP = 0.32;
/** The recorded second, at the clip's slightly easier pace. */
const TOSS_AT = (recordedEvents("toss").release * 1.3) / 1.1;
const LOW = recordedEvents("scoop").low;
/** A recorded person bending for something on the ground, straightened up over a wider base. */
const bending = (c: number, end: number): Pick<PlayedKeys, "pelvis" | "hips" | "chest"> => {
  const middle = recordedMoment("scoop", LOW).pelvis;
  const over = (row: readonly number[]): number[] => [
    (row[0] - middle[0]) * 0.5,
    row[1] + 0.08,
    row[2] - middle[2] - 0.03,
  ];
  // They reach with one hand and tip that way; both hands go down here.
  const level = ([yaw, pitch, roll]: readonly number[]): number[] => [yaw * 0.5, pitch, roll * 0.3];
  const ready = { ...recordedMoment("scoop", 0), ...READY };
  const gathered = { ...ready, ...GATHER };
  const { pelvis, hips, chest } = playTake({
    take: "scoop",
    pace: [
      [0, 0.45],
      [c, LOW - 0.04],
      [c + 0.09, LOW + 0.06],
      [end, 1.95],
    ],
    from: 0,
    to: end,
    shape: (moment, t) => {
      const upright = {
        ...moment,
        pelvis: over(moment.pelvis),
        hips: level(moment.hips),
        chest: level(moment.chest),
      };
      const down = mixMoment(upright, ready, { body: 1 - rise(t, 0, c * 0.7) });
      return mixMoment(down, gathered, { body: rise(t, c + 0.1, end - 0.1) });
    },
  });
  return { pelvis, hips, chest };
};

/** Low, wide base with the glove on the ground out front and the bare hand ready above it. */
export const fieldGround: ClipBuilder = () => {
  const c = 0.5;
  return {
    duration: 1.05,
    loop: false,
    markers: { catch: c },
    reach: { marker: "catch", with: "glove", before: 0.35, after: 0.3 },
    ...bending(c, 1.05),
    look: [
      [0, ...BALL_LOOK],
      [0.25, 0, 0, 5],
      [c, 0, 0, 0.75],
      [0.7, 0, 0.6, 0.6],
      [1.05, ...BALL_LOOK],
    ],
    armL: [
      [0, readyArmL],
      [0.3, pin("l", [0.12, 0.3, 0.5], { ...DROP, turn: -80, flex: 0 })],
      [c, pin("l", [0.05, 0.13, 0.58], { ...DROP, turn: -88, flex: 6 })],
      [c + 0.08, pin("l", [0.05, 0.16, 0.5], { ...DROP, turn: -80, flex: 18 })],
      [0.9, gatherL],
    ],
    armR: [
      [0, readyArmR],
      [0.3, pin("r", [-0.16, 0.44, 0.48], { ...DROP, turn: -20 })],
      [c, pin("r", [-0.12, 0.4, 0.58], { ...DROP, turn: 40, flex: -20 })],
      [c + 0.08, pin("r", [-0.07, 0.36, 0.54], { ...DROP, turn: 60, flex: 10 })],
      [0.9, gatherR],
    ],
    footL: [
      key(0, READY.footL),
      [0.05, ...READY.footL],
      [0.18, 0.38, 0.05, 0.2, 14, 10],
      [0.32, 0.4, 0, 0.28, 14, 0],
      [0.62, 0.4, 0, 0.28, 14, 0],
      [0.76, 0.3, 0.05, 0.3, -20, 10],
      [0.92, 0.2, 0, 0.34, -50, 0],
    ],
    footR: [
      key(0, READY.footR),
      [0.6, -0.36, 0, 0.06, -16, 6],
      [0.7, -0.36, 0, 0.06, -22, 24],
      [0.86, -0.36, 0, 0.06, -55, 26],
      [1.0, -0.36, 0, 0.06, -62, 12],
    ],
  };
};

/** Crossover step and a glove turned over on the far side. */
export const fieldBackhand: ClipBuilder = () => {
  const c = 0.52;
  return {
    duration: 1.15,
    loop: false,
    markers: { catch: c },
    reach: { marker: "catch", with: "glove", before: 0.3, after: 0.3 },
    exit: { x: -0.7, z: 0.05, yaw: 0 },
    pelvis: [
      key(0, READY.pelvis),
      [0.22, -0.2, 0.76, -0.06],
      [c, -0.62, 0.58, -0.02],
      [c + 0.12, -0.7, 0.58, -0.02],
      at(1.1, GATHER.pelvis, -0.7, 0.05),
    ],
    hips: [
      key(0, READY.hips),
      [0.22, -42, 30, 0],
      [c, -58, 36, 0],
      [c + 0.12, -56, 34, 0],
      key(1.1, GATHER.hips),
    ],
    chest: [
      key(0, READY.chest),
      [0.22, -4, 20, 0],
      [c, 2, 30, 6],
      [c + 0.12, 2, 28, 6],
      key(1.1, GATHER.chest),
    ],
    look: [
      [0, ...BALL_LOOK],
      [0.25, -1, 0, 5],
      [c, -1.3, 0, 0.6],
      [0.8, -1, 0.6, 1],
      [1.15, -0.7, 1, 18],
    ],
    armL: [
      [0, readyArmL],
      [0.28, pin("l", [-0.75, 0.42, 0.42], { ...DROP, turn: 40 })],
      [c, pin("l", [-1.12, 0.26, 0.42], { ...DROP, turn: 88, flex: 4 })],
      [c + 0.12, pin("l", [-1.12, 0.32, 0.36], { ...DROP, turn: 70, flex: 25 })],
      [1.05, gatherL],
    ],
    armR: [
      [0, readyArmR],
      [0.28, hand("r", [0.2, -0.35, -0.05], { turn: 20 })],
      [c, hand("r", [0.26, -0.3, -0.16], { elbow: [0.5, 0, -1], turn: 20 })],
      [1.05, gatherR],
    ],
    footL: [
      key(0, READY.footL),
      [0.08, 0.36, 0, 0.12, 0, 24],
      [0.24, -0.35, 0.1, 0.22, -60, 14],
      [0.42, -0.98, 0, 0.26, -62, 0],
      [0.72, -0.98, 0, 0.26, -62, 0],
      [0.88, -0.75, 0.05, 0.36, -56, 10],
      [1.04, -0.5, 0, 0.39, -50, 0],
    ],
    footR: [
      key(0, READY.footR),
      [0.16, -0.36, 0, 0.06, -70, 8],
      [0.7, -0.36, 0, 0.06, -80, 50],
      [0.86, -0.7, 0.06, 0.08, -70, 24],
      [1.02, -1.06, 0, 0.11, -62, 10],
    ],
  };
};

/** An easy one back to the pitcher: a short step, hardly any legs, arm over the top. */
export const fieldToss: ClipBuilder = () => {
  const { release } = recordedEvents("toss");
  const from = { ...recordedMoment("toss", 0), ...STAND, armL: gatherL, armR: gatherR };
  const pushed = (t: number): number => rise(t, 0.12, release + 0.05) * STEP;
  const exit = { x: 0, z: STEP, yaw: 0 };
  const to = {
    ...from,
    pelvis: at(0, STAND.pelvis, 0, STEP).slice(1),
    armL: STAND.armL,
    armR: STAND.armR,
  };
  const end = 1.3;
  const middle = recordedMoment("toss", 0).pelvis;
  const played = playTake({
    take: "toss",
    pace: [
      [0, 0],
      [end, 1.1],
    ],
    from: 0,
    to: end,
    shape: (moment, t) => {
      const [x, y, z] = moment.pelvis;
      const stood = {
        ...moment,
        pelvis: [
          x - middle[0] + STAND.pelvis[0],
          Math.min(y, STAND.pelvis[1]) - 0.045 * rise(t, 0.1, 0.4) * (1 - rise(t, 0.8, 1.2)),
          z - middle[2] + STAND.pelvis[2] + pushed(t),
        ],
        armR: throwingWrist(moment.armR, t - TOSS_AT, 0.2),
      };
      const joined = mixMoment(stood, from, { body: 1 - rise(t, 0, 0.22) });
      return mixMoment(joined, to, { body: rise(t, 0.85, end - 0.03) });
    },
  });
  return {
    ...played,
    duration: end,
    loop: false,
    markers: { release: TOSS_AT },
    exit,
    look: [
      [0, 0, 1.4, 18],
      [end, 0, 1.5, 18],
    ],
    footL: [
      key(0, STAND.footL),
      [0.18, ...STAND.footL],
      at(0.34, [STAND.footL[0], 0.07, STAND.footL[2] + 0.02, 8, 6], 0, STEP * 0.6),
      at(0.48, STAND.footL, 0, STEP),
      at(end, STAND.footL, 0, STEP),
    ],
    footR: [
      key(0, STAND.footR),
      [0.42, ...STAND.footR],
      [TOSS_AT, ...STAND.footR.slice(0, 4), 26],
      [0.74, ...STAND.footR.slice(0, 4), 32],
      at(0.9, [STAND.footR[0], 0.06, STAND.footR[2], -10, 14], 0, STEP * 0.6),
      at(1.04, STAND.footR, 0, STEP),
      at(end, STAND.footR, 0, STEP),
    ],
    gripR: [
      [0, 0.7],
      [TOSS_AT - 0.01, 0.7],
      [TOSS_AT + 0.05, 0.2],
      [end, 0.35],
    ],
  };
};

const throwBase = throwBody(0, 0.55, 1.35);
export const fieldThrow: ClipBuilder = () => ({
  ...throwBase,
  ...throwArms(0, 0.55, 1.35, gatherL, gatherR),
  pelvis: [key(0, GATHER.pelvis), ...throwBase.pelvis],
  hips: [key(0, GATHER.hips), ...throwBase.hips],
  chest: [key(0, GATHER.chest), ...throwBase.chest],
});
