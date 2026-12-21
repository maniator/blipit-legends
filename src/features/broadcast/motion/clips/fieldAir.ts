import { hand, joints } from "../arms";
import type { ClipBuilder } from "./shared";
import {
  BALL_LOOK,
  GATHER,
  gatherL,
  gatherR,
  key,
  READY,
  readyArmL,
  readyArmR,
  STAND,
} from "./shared";

/** Set up under a fly ball and catch it with two hands above the cap. */
export const fieldCatchHigh: ClipBuilder = () => {
  const c = 0.6;
  const over = { elbow: [0.75, -0.55, 0.35] as const };
  const up = hand("l", [-0.02, 0.4, 0.3], { ...over, turn: 10, flex: -28 });
  const upR = hand("r", [-0.13, 0.36, 0.33], { ...over, turn: 10, flex: -20 });
  return {
    duration: 1.3,
    loop: false,
    markers: { catch: c },
    reach: { marker: "catch", with: "glove", before: 0.32, after: 0.25 },
    pelvis: [
      key(0, STAND.pelvis),
      [0.3, 0, 0.93, -0.02],
      [c, 0, 0.96, 0],
      [c + 0.12, 0, 0.93, 0],
      key(1.25, GATHER.pelvis),
    ],
    hips: [key(0, STAND.hips), [0.3, -8, 0, 0], [c, -6, -3, 0], key(1.25, GATHER.hips)],
    chest: [key(0, STAND.chest), [0.3, -4, -6, 0], [c, 0, -10, 0], key(1.25, GATHER.chest)],
    look: [
      [0, 0, 14, 16],
      [0.4, 0.1, 6, 4],
      [c, 0.05, 2.6, 1],
      [0.85, 0, 1.5, 1.2],
      [1.25, ...BALL_LOOK],
    ],
    armL: [
      [0, readyArmL],
      [0.38, up],
      [c, up],
      [c + 0.12, hand("l", [-0.02, 0.18, 0.32], { elbow: [0.7, -0.7, 0], flex: 0 })],
      [1.2, gatherL],
    ],
    armR: [
      [0, readyArmR],
      [0.42, upR],
      [c, upR],
      [c + 0.12, hand("r", [-0.02, 0.18, 0.32], { elbow: [0.7, -0.7, 0], flex: 10 })],
      [1.2, gatherR],
    ],
    footL: [
      key(0, STAND.footL),
      [0.12, 0.17, 0.05, 0.2, 10, 10],
      [0.28, 0.18, 0, 0.26, 10, 0],
      [0.95, 0.18, 0, 0.26, 10, 0],
      [1.08, 0.19, 0.04, 0.3, -20, 10],
      [1.22, 0.2, 0, 0.34, -50, 0],
    ],
    footR: [
      key(0, STAND.footR),
      [0.9, -0.15, 0, 0.08, -14, 0],
      [1.0, -0.24, 0.05, 0.08, -40, 14],
      [1.14, -0.34, 0, 0.06, -62, 10],
    ],
  };
};

export const fieldLeap: ClipBuilder = () => {
  const c = 0.5;
  return {
    duration: 1.35,
    loop: false,
    markers: { catch: c },
    reach: { marker: "catch", with: "glove", before: 0.24, after: 0.2 },
    pelvis: [
      key(0, READY.pelvis),
      [0.16, 0, 0.68, -0.1],
      [0.26, 0.02, 0.95, 0.0],
      [0.38, 0.04, 1.28, 0.06],
      [c, 0.05, 1.47, 0.12],
      [0.62, 0.05, 1.35, 0.16],
      [0.76, 0.04, 0.96, 0.2],
      [0.88, 0.02, 0.76, 0.2],
      [1.25, 0, STAND.pelvis[1], 0.2],
    ],
    hips: [
      key(0, READY.hips),
      [0.16, 0, 36, 0],
      [0.27, -8, 4, 0],
      [c, -14, -6, 5],
      [0.76, -6, 8, 0],
      [0.9, 0, 26, 0],
      key(1.3, STAND.hips),
    ],
    chest: [
      key(0, READY.chest),
      [0.16, 0, 18, 0],
      [0.27, 4, -4, 0],
      [c, 14, -12, 10],
      [0.76, 4, 4, 2],
      [0.9, 0, 14, 0],
      key(1.3, STAND.chest),
    ],
    look: [
      [0, 0, 6, 16],
      [c, 0.3, 3.2, 0.9],
      [0.8, 0.1, 1.6, 2],
      [1.3, ...BALL_LOOK],
    ],
    armL: [
      [0, readyArmL],
      [0.16, hand("l", [0.12, -0.44, 0.0], { elbow: [0.6, -0.2, -0.9] })],
      [0.26, hand("l", [0.12, -0.06, 0.42], { elbow: [0.6, -0.8, -0.2] })],
      [0.36, joints("l", { raise: 140, forward: 50, external: 90, bend: 40, turn: 10 })],
      [c, joints("l", { raise: 164, forward: 30, external: 90, bend: 12, turn: 10, flex: -12 })],
      [0.7, joints("l", { raise: 120, forward: 50, external: 80, bend: 60 })],
      [1.1, gatherL],
    ],
    armR: [
      [0, readyArmR],
      [0.16, hand("r", [0.14, -0.44, -0.08], { elbow: [0.6, -0.2, -0.9] })],
      [0.36, joints("r", { raise: 80, forward: 40, external: 50, bend: 60 })],
      [c, joints("r", { raise: 58, forward: 10, external: 20, bend: 58, turn: 40 })],
      [0.76, joints("r", { raise: 60, forward: 40, external: 20, bend: 60, turn: 30 })],
      [1.1, gatherR],
    ],
    footL: [
      key(0, READY.footL),
      [0.18, 0.36, 0, 0.12, 14, 16],
      [0.27, 0.36, 0, 0.12, 10, 62],
      [0.33, 0.28, 0.17, 0.02, 7, 68],
      [0.4, 0.22, 0.34, -0.04, 4, 66],
      [c, 0.16, 0.5, -0.2, 0, 70],
      [0.64, 0.2, 0.26, 0.12, 6, 48],
      [0.77, 0.26, 0, 0.36, 12, 20],
      [0.86, 0.26, 0, 0.36, 12, 0],
    ],
    footR: [
      key(0, READY.footR),
      [0.18, -0.36, 0, 0.06, -14, 16],
      [0.28, -0.36, 0, 0.06, -10, 64],
      [0.33, -0.28, 0.17, -0.02, -8, 70],
      [0.4, -0.2, 0.36, -0.14, -6, 72],
      [c, -0.14, 0.56, -0.34, -4, 82],
      [0.66, -0.2, 0.3, 0.0, -8, 52],
      [0.79, -0.24, 0, 0.22, -14, 24],
      [0.88, -0.24, 0, 0.22, -14, 0],
    ],
    exit: { x: 0, z: 0.2, yaw: 0 },
  };
};

/** Upper body of a catch on the run: the reach rides on the running gait. */
export const RUN_CATCH = {
  duration: 0.9,
  catch: 0.5,
  armL: joints("l", { raise: 122, forward: 58, external: 82, bend: 34, turn: 10, flex: -20 }),
  tuckL: gatherL,
  look: [0.2, 3.2, 2.2] as const,
};
