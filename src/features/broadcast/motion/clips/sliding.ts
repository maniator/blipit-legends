import { hand } from "../arms";
import { pin } from "../clip";
import { runningRows } from "../gait";
import type { ClipBuilder } from "./shared";
import { key, STAND, standArmL, standArmR } from "./shared";

/** Slides start in a sprint and put the lead foot, or the hands, on a base at this distance. */
export const SLIDE_REACH = 4;
/** The run a slide comes out of, as the left foot lands. */
const sprint = (): ReturnType<typeof runningRows> => runningRows(7, 0);

/** Bent-leg slide on the left hip: right leg leads, left shin folds beneath it. */
export const slideFeet: ClipBuilder = () => {
  const touch = 0.62;
  const z = SLIDE_REACH;
  return {
    duration: 2.3,
    loop: false,
    markers: { plant: 0.27, touch },
    reach: { marker: "touch", with: "footR", before: 0.35, after: 1.2 },
    exit: { x: 0, z: z - 0.42, yaw: 0 },
    pelvis: [
      // Before zero only to carry the runner's speed into the first frame.
      [-0.1, 0, sprint().pelvis[1] + 0.01, -0.72],
      [0, 0, sprint().pelvis[1], 0],
      [0.1, 0, 0.8, 0.74],
      [0.18, 0.02, 0.56, 1.3],
      [0.27, 0.04, 0.27, 1.86],
      [0.34, 0.05, 0.18, 2.2],
      [0.48, 0.05, 0.15, 2.7],
      [touch, 0.05, 0.15, 3.04],
      [0.8, 0.05, 0.17, 3.3],
      [0.95, 0.04, 0.22, 3.42],
      [1.2, 0.02, 0.5, 3.5],
      [1.5, 0, 0.86, 3.55],
      [1.9, ...[0, STAND.pelvis[1], z - 0.42]],
    ],
    hips: [
      [0, ...sprint().hips],
      [0.12, 6, -10, -4],
      [0.27, 20, -50, -14],
      [0.36, 24, -66, -20],
      [touch, 22, -62, -18],
      [0.85, 18, -38, -14],
      [1.15, 8, 18, -4],
      [1.5, 0, 20, 0],
      key(1.95, STAND.hips),
    ],
    chest: [
      [0, ...sprint().chest],
      [0.12, -4, 14, 4],
      [0.27, -14, 18, 10],
      [0.4, -14, 12, 12],
      [touch, -16, 18, 12],
      [0.85, -12, 34, 8],
      [1.15, -4, 24, 0],
      key(1.95, STAND.chest),
    ],
    look: [
      [0, 0, 1.2, 14],
      [0.3, 0, 0.3, 8],
      [0.9, 0, 0.4, 7],
      [1.6, 6, 1.5, 14],
    ],
    armL: [
      [0, sprint().armL],
      [0.16, hand("l", [0.3, -0.12, 0.2], { elbow: [0.5, -0.7, -0.5], turn: 60 })],
      [0.34, hand("l", [0.42, -0.02, 0.12], { elbow: [0.4, -0.8, -0.4], turn: 60, flex: -20 })],
      [touch, hand("l", [0.42, 0.04, 0.16], { elbow: [0.4, -0.8, -0.4], turn: 60, flex: -20 })],
      [0.95, hand("l", [0.26, -0.4, 0.12], { elbow: [0.6, -0.3, -0.8], turn: 70, flex: -40 })],
      [1.4, hand("l", [0.18, -0.4, 0.22], { turn: 25 })],
      [1.95, standArmL],
    ],
    armR: [
      [0, sprint().armR],
      [0.16, hand("r", [0.34, 0.0, 0.2], { elbow: [0.5, -0.7, -0.4], turn: 40 })],
      [0.34, hand("r", [0.36, 0.2, 0.18], { elbow: [0.6, -0.7, -0.3], turn: 30 })],
      [touch, hand("r", [0.34, 0.16, 0.24], { elbow: [0.6, -0.7, -0.3], turn: 30 })],
      [0.95, hand("r", [0.2, -0.2, 0.36], { turn: 30 })],
      [1.4, hand("r", [0.18, -0.4, 0.22], { turn: 25 })],
      [1.95, standArmR],
    ],
    footL: [
      [0, ...sprint().footL],
      [0.05, 0.05, 0, 0.38, 0, 30],
      [0.09, 0.05, 0, 0.38, -8, 58],
      [0.19, 0.0, 0.05, 1.42, -34, 40, 20],
      [0.27, -0.2, 0.09, 2.0, -72, 58, 45],
      [0.34, -0.1, 0.05, 2.54, -78, 60, 58],
      [0.48, -0.16, 0.045, 3.06, -84, 60, 62],
      [touch, -0.16, 0.045, 3.46, -84, 60, 62],
      [0.8, -0.1, 0.03, 3.62, -70, 54, 50],
      [0.95, -0.02, 0, 3.67, -40, 44, 30],
      [1.45, 0.04, 0, 3.67, -10, 30, 0],
      [1.62, 0.1, 0.05, z - 0.32, 8, 12],
      [1.8, 0.16, 0, z - 0.23, 20, 0],
    ],
    footR: [
      [0, ...sprint().footR],
      [0.08, -0.05, 0.36, 0.5, 0, 66],
      [0.16, -0.05, 0.42, 1.55, 0, 10],
      [0.27, -0.05, 0.26, 2.72, 0, -22],
      [0.34, -0.04, 0.17, 3.16, 0, -28],
      [0.48, -0.03, 0.11, 3.67, 4, -30],
      [touch, -0.03, 0.1, z, 6, -28],
      [1.2, -0.03, 0.09, z, 0, -4],
      [1.62, -0.03, 0.09, z, 0, 10],
      [1.8, -0.12, 0.1, z - 0.18, -8, 12],
      [1.98, -0.15, 0, z - 0.34, -14, 0],
    ],
    gripL: [[0, 0.45]],
    gripR: [[0, 0.45]],
  };
};

/** Headfirst: long, flat dive with the chest up and both hands reaching. */
export const slideHead: ClipBuilder = () => {
  const touch = 0.62;
  const z = SLIDE_REACH;
  const base = z - 1.06;
  return {
    duration: 2.6,
    loop: false,
    markers: { plant: 0.34, touch },
    reach: { marker: "touch", with: "handL", before: 0.35, after: 0.7 },
    exit: { x: 0, z: z - 0.62, yaw: 0 },
    pelvis: [
      // Before zero only to carry the runner's speed into the first frame.
      [-0.1, 0, sprint().pelvis[1] + 0.01, -0.72],
      [0, 0, sprint().pelvis[1], 0],
      [0.1, 0, 0.76, 0.72],
      [0.2, 0, 0.6, 1.36],
      [0.3, 0, 0.36, 1.9],
      [0.38, 0, 0.19, 2.26],
      [0.5, 0, 0.15, 2.66],
      [touch, 0, 0.15, base],
      [0.8, 0, 0.15, base + 0.14],
      [1.1, 0, 0.2, base + 0.18],
      [1.25, 0, 0.37, base + 0.24],
      [1.45, 0, 0.5, base + 0.34],
      [1.8, 0, 0.72, base + 0.55],
      [2.2, 0, STAND.pelvis[1], z - 0.62],
    ],
    hips: [
      [0, ...sprint().hips],
      [0.1, -4, 38, 0],
      [0.2, 0, 66, 0],
      [0.3, 0, 82, 0],
      [0.4, 0, 90, 0],
      [touch, 0, 88, 0],
      [1.1, 0, 82, 0],
      [1.45, 0, 58, 0],
      [1.8, 0, 38, 0],
      key(2.25, STAND.hips),
    ],
    chest: [
      [0, ...sprint().chest],
      [0.1, 0, 6, 0],
      [0.3, 0, -14, 0],
      [touch, 0, -18, 0],
      [1.1, 0, -20, 0],
      [1.45, 0, 6, 0],
      key(2.25, STAND.chest),
    ],
    look: [
      [0, 0, 1, 12],
      [0.3, 0, 0.3, 8],
      [1.2, 0, 0.5, 9],
      [2, 6, 1.5, 14],
    ],
    armL: [
      [0, sprint().armL],
      [0.2, hand("l", [0.06, 0.24, 0.38], { elbow: [0.8, -0.1, -0.3], turn: 60 })],
      [0.36, hand("l", [0.0, 0.48, 0.14], { elbow: [0.9, 0, -0.4], turn: 60, flex: -25 })],
      [touch, hand("l", [-0.02, 0.5, 0.2], { elbow: [0.9, 0, -0.4], turn: 60, flex: -20 })],
      [0.85, hand("l", [0.02, 0.4, 0.16], { elbow: [0.9, 0, -0.4], turn: 60, flex: -20 })],
      [1.12, pin("l", [0.24, 0.1, base + 0.62], { elbow: [0.6, 0.2, -0.8], turn: 80, flex: -60 })],
      [1.45, pin("l", [0.2, 0.12, base + 0.85], { elbow: [0.6, 0.2, -0.8], turn: 80, flex: -60 })],
      [1.85, hand("l", [0.12, -0.4, 0.25], { turn: 30 })],
      [2.25, standArmL],
    ],
    armR: [
      [0, sprint().armR],
      [0.2, hand("r", [0.06, 0.24, 0.38], { elbow: [0.8, -0.1, -0.3], turn: 60 })],
      [0.36, hand("r", [0.03, 0.47, 0.14], { elbow: [0.9, 0, -0.4], turn: 60, flex: -25 })],
      [touch, hand("r", [0.02, 0.46, 0.2], { elbow: [0.9, 0, -0.4], turn: 60, flex: -20 })],
      [0.85, hand("r", [0.05, 0.36, 0.18], { elbow: [0.9, 0, -0.4], turn: 60, flex: -20 })],
      [1.12, pin("r", [-0.24, 0.1, base + 0.62], { elbow: [0.6, 0.2, -0.8], turn: 80, flex: -60 })],
      [1.45, pin("r", [-0.2, 0.12, base + 0.85], { elbow: [0.6, 0.2, -0.8], turn: 80, flex: -60 })],
      [1.85, hand("r", [0.12, -0.4, 0.25], { turn: 30 })],
      [2.25, standArmR],
    ],
    footL: [
      [0, ...sprint().footL],
      [0.08, 0.05, 0, 0.34, 0, 40],
      [0.16, 0.05, 0.0, 0.42, 0, 76],
      [0.28, 0.08, 0.3, 1.12, 0, 95],
      [0.4, 0.1, 0.16, 1.56, 0, 84],
      [touch, 0.12, 0.05, base - 0.94, 0, 80],
      [0.8, 0.12, 0.03, base - 0.82, 0, 78],
      [1.1, 0.12, 0.0, base - 0.74, 0, 74],
      [1.3, 0.12, 0.05, base - 0.3, 0, 66],
      [1.5, 0.14, 0, base + 0.42, 6, 34],
      [1.8, 0.14, 0, base + 0.42, 8, 34],
      [2.05, 0.15, 0.06, base + 0.66, 12, 14],
      [2.25, 0.16, 0, z - 0.43, 20, 0],
    ],
    footR: [
      [0, ...sprint().footR],
      [0.1, -0.05, 0.42, 0.0, 0, 95],
      [0.2, -0.07, 0.4, 0.5, 0, 98],
      [0.32, -0.1, 0.34, 1.08, 0, 98],
      [0.44, -0.11, 0.16, 1.7, 0, 88],
      [touch, -0.12, 0.07, base - 0.93, 0, 80],
      [0.8, -0.12, 0.03, base - 0.78, 0, 80],
      [1.1, -0.12, 0.0, base - 0.78, 0, 76],
      [1.5, -0.13, 0.0, base - 0.12, -4, 70],
      [1.8, -0.14, 0.0, base - 0.12, -6, 66],
      [1.95, -0.15, 0.08, base + 0.3, -10, 34],
      [2.12, -0.15, 0, z - 0.54, -14, 0],
    ],
    gripL: [[0, 0.3]],
    gripR: [[0, 0.3]],
  };
};
