import { hand, joints } from "../arms";
import { pin } from "../clip";
import type { Keys } from "../tracks";
import type { ClipBuilder } from "./shared";
import { BALL_LOOK, gatherL, gatherR, key, readyArmL, readyArmR, STAND } from "./shared";

/** Metres behind where these start that the wall stands. */
export const WALL_BEHIND = 0.92;
/** Where the hips are with the back against it. */
const BACK = -WALL_BEHIND + 0.24;

/** Two steps back with the bare hand feeling for the wall, until the back is against it. */
const backTo = {
  pelvis: [
    key(0, STAND.pelvis),
    [0.3, 0.02, 0.92, -0.2],
    [0.58, -0.02, 0.92, BACK + 0.16],
    [0.86, 0, 0.93, BACK],
  ] as Keys,
  footL: [
    key(0, STAND.footL),
    [0.06, ...STAND.footL],
    [0.2, 0.17, 0.07, -0.12, 10, 16],
    [0.36, 0.18, 0, -0.34, 12, 0],
    [0.62, 0.18, 0, -0.34, 12, 12],
    [0.74, 0.19, 0.05, BACK + 0.24, 14, 12],
    [0.86, 0.2, 0, BACK + 0.2, 14, 0],
  ] as Keys,
  footR: [
    key(0, STAND.footR),
    [0.34, ...STAND.footR],
    [0.47, -0.2, 0.07, -0.3, -16, 16],
    [0.62, -0.23, 0, BACK + 0.12, -20, 0],
  ] as Keys,
};
const feels = pin("r", [-0.56, 1.12, -WALL_BEHIND + 0.16], {
  elbow: [0.7, -0.3, -0.5],
  turn: 60,
  flex: -55,
});

/** A deep fly hauled in with the back against the wall. */
export const fieldWallCatch: ClipBuilder = () => {
  const c = 1.15;
  const up = joints("l", { raise: 146, forward: 48, external: 88, bend: 30, turn: 10, flex: -20 });
  return {
    duration: 2.1,
    loop: false,
    markers: { plant: 0.86, catch: c },
    reach: { marker: "catch", with: "glove", before: 0.34, after: 0.3 },
    exit: { x: 0, z: BACK + 0.4, yaw: 0 },
    pelvis: [
      ...backTo.pelvis,
      [c, 0, 0.965, BACK],
      [c + 0.2, 0, 0.92, BACK + 0.02],
      [1.65, 0, 0.92, BACK + 0.12],
      [2.05, 0, STAND.pelvis[1], BACK + 0.4],
    ],
    hips: [
      key(0, STAND.hips),
      [0.3, -10, 2, 0],
      [0.86, -6, -4, 0],
      [c, -4, -5, 0],
      key(2.05, STAND.hips),
    ],
    chest: [
      key(0, STAND.chest),
      [0.3, -8, -4, 0],
      [0.86, 2, -8, 0],
      [c, 6, -12, 4],
      [1.5, 0, 2, 0],
      key(2.05, STAND.chest),
    ],
    look: [
      [0, 0, 14, 14],
      [0.7, 0.1, 8, 4],
      [c, 0.15, 3, 0.9],
      [1.5, 0, 1.4, 1.4],
      [2.05, ...BALL_LOOK],
    ],
    armL: [
      [0, readyArmL],
      [0.6, hand("l", [0.1, 0.16, 0.36], { elbow: [0.8, -0.6, 0], turn: 0 })],
      [0.95, up],
      [c, up],
      [1.42, hand("l", [0.0, 0.02, 0.34], { elbow: [0.8, -0.6, 0] })],
      [2.0, gatherL],
    ],
    armR: [
      [0, readyArmR],
      [0.5, feels],
      [c + 0.1, feels],
      [1.7, gatherR],
    ],
    footL: [
      ...backTo.footL,
      [1.62, 0.2, 0, BACK + 0.2, 14, 0],
      [1.78, 0.18, 0.06, BACK + 0.4, 10, 14],
      [1.94, STAND.footL[0], 0, BACK + 0.4 + STAND.footL[2], 8, 0],
    ],
    footR: [
      ...backTo.footR,
      [1.36, -0.23, 0, BACK + 0.12, -20, 0],
      [1.5, -0.2, 0.06, BACK + 0.3, -16, 14],
      [1.66, STAND.footR[0], 0, BACK + 0.4 + STAND.footR[2], -14, 0],
    ],
  };
};

/** The same with a jump: up along the wall, the ball taken above it, and the glove held up. */
export const fieldWallLeap: ClipBuilder = () => {
  const c = 1.32;
  const top = joints("l", { raise: 174, forward: 34, external: 90, bend: 6, turn: 10, flex: -14 });
  const shows = joints("l", { raise: 128, forward: 60, external: 88, bend: 42, turn: 10 });
  return {
    duration: 2.85,
    loop: false,
    markers: { plant: 0.94, catch: c },
    reach: { marker: "catch", with: "glove", before: 0.24, after: 0.2 },
    exit: { x: 0, z: BACK + 0.4, yaw: 0 },
    pelvis: [
      ...backTo.pelvis.slice(0, 3),
      [0.82, 0, 0.78, BACK + 0.12],
      [0.93, 0, 0.72, BACK + 0.14],
      // Off the ground from here until the feet are back: up and down as gravity has it.
      [1.03, 0, 1.07, BACK + 0.05],
      [1.1, 0, 1.25, BACK + 0.03],
      [1.2, 0, 1.42, BACK + 0.01],
      [c, 0, 1.49, BACK],
      [1.44, 0, 1.42, BACK + 0.03],
      [1.54, 0, 1.25, BACK + 0.06],
      [1.62, 0, 1.03, BACK + 0.09],
      [1.76, 0, 0.75, BACK + 0.14],
      [2.02, 0, 0.86, BACK + 0.16],
      [2.32, 0, 0.92, BACK + 0.2],
      [2.8, 0, STAND.pelvis[1], BACK + 0.4],
    ],
    hips: [
      key(0, STAND.hips),
      [0.3, -10, 2, 0],
      [0.84, 0, 28, 0],
      [0.96, 0, 32, 0],
      [1.04, -4, 4, 0],
      [c, -8, -4, 5],
      [1.62, 0, 8, 0],
      [1.76, 0, 26, 0],
      [2.1, 0, 10, 0],
      key(2.8, STAND.hips),
    ],
    chest: [
      key(0, STAND.chest),
      [0.3, -8, -4, 0],
      [0.96, 0, 12, 0],
      [1.04, 2, -4, 0],
      [c, 10, -8, 9],
      [1.62, 4, 2, 2],
      [1.76, 0, 12, 0],
      [2.1, 0, -2, 0],
      key(2.8, STAND.chest),
    ],
    look: [
      [0, 0, 14, 14],
      [0.8, 0.1, 9, 6.5],
      [1.05, 0.15, 6.5, 3.6],
      [c, 0.2, 4.4, 1.6],
      [1.75, 0.2, 2.4, 0.6],
      [2.2, 0.1, 2, 1],
      [2.7, ...BALL_LOOK],
    ],
    armL: [
      [0, readyArmL],
      [0.6, hand("l", [0.1, 0.1, 0.36], { elbow: [0.8, -0.6, 0], turn: 0 })],
      [0.96, hand("l", [0.14, -0.3, 0.3], { elbow: [0.6, -0.5, -0.6] })],
      [1.1, hand("l", [0.1, 0.12, 0.42], { elbow: [0.6, -0.8, -0.1] })],
      [1.2, joints("l", { raise: 144, forward: 46, external: 90, bend: 34, turn: 10 })],
      [c, top],
      [1.42, top],
      [1.76, shows],
      [2.15, shows],
      [2.6, gatherL],
    ],
    armR: [
      [0, readyArmR],
      [0.5, feels],
      [0.68, feels],
      [0.96, hand("r", [0.24, -0.3, -0.16], { elbow: [0.5, 0.1, -0.9], turn: 20 })],
      [1.2, joints("r", { raise: 66, forward: 24, external: 40, bend: 56, turn: 40 })],
      [c, joints("r", { raise: 58, forward: 14, external: 20, bend: 54, turn: 40 })],
      [1.66, joints("r", { raise: 48, forward: 40, external: 10, bend: 56, turn: 30 })],
      [2.5, gatherR],
    ],
    footL: [
      ...backTo.footL.slice(0, 4),
      [0.5, 0.18, 0, -0.34, 12, 8],
      [0.62, 0.21, 0.05, BACK + 0.3, 14, 12],
      [0.74, 0.24, 0, BACK + 0.26, 16, 6],
      [0.93, 0.24, 0, BACK + 0.26, 16, 14],
      [1.03, 0.24, 0.01, BACK + 0.24, 14, 58],
      [1.1, 0.22, 0.2, BACK + 0.16, 12, 66, 0, 0.6],
      [1.2, 0.18, 0.36, BACK + 0.14, 9, 64, 0, 1],
      [c, 0.17, 0.43, BACK + 0.14, 8, 60, 0, 1],
      [1.46, 0.19, 0.34, BACK + 0.19, 10, 50, 0, 0.7],
      [1.56, 0.22, 0.16, BACK + 0.25, 13, 36, 0, 0.2],
      [1.62, 0.23, 0, BACK + 0.28, 14, 26, 0, 0],
      [1.72, 0.23, 0, BACK + 0.28, 14, 0, 0, 0],
      [2.46, 0.23, 0, BACK + 0.28, 14, 0, 0, 0],
      [2.6, 0.2, 0.05, BACK + 0.36, 10, 12, 0, 0],
      [2.74, STAND.footL[0], 0, BACK + 0.4 + STAND.footL[2], 8, 0],
    ],
    footR: [
      ...backTo.footR,
      [0.93, -0.23, 0, BACK + 0.12, -20, 14],
      [1.03, -0.23, 0, BACK + 0.12, -18, 64],
      [1.1, -0.21, 0.21, BACK + 0.1, -14, 70, 0, 0.6],
      [1.2, -0.17, 0.42, BACK + 0.14, -10, 72, 0, 1],
      [c, -0.15, 0.54, BACK + 0.2, -8, 70, 0, 1],
      [1.46, -0.18, 0.37, BACK + 0.18, -12, 54, 0, 0.7],
      [1.56, -0.22, 0.15, BACK + 0.17, -16, 38, 0, 0.2],
      [1.64, -0.23, 0, BACK + 0.16, -18, 26, 0, 0],
      [1.74, -0.23, 0, BACK + 0.16, -18, 0, 0, 0],
      [2.2, -0.23, 0, BACK + 0.16, -18, 0, 0, 0],
      [2.34, -0.2, 0.05, BACK + 0.3, -16, 12, 0, 0],
      [2.48, STAND.footR[0], 0, BACK + 0.4 + STAND.footR[2], -14, 0],
    ],
  };
};
