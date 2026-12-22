import { hand } from "../arms";
import { type ArmKey, pin } from "../clip";
import { runningRows } from "../gait";
import type { Keys } from "../tracks";
import type { ClipBuilder } from "./shared";
import { key, STAND, standArmL, standArmR } from "./shared";

/** Slides start in a sprint and put the lead foot, or the hands, on a base at this distance. */
export const SLIDE_REACH = 4;
/** The run a slide comes out of, as the left foot lands. */
const sprint = (): ReturnType<typeof runningRows> => runningRows(7, 0);

/**
 * Bent-leg slide on the left hip: right leg leads, left shin folds beneath it. The runner stays
 * down with a foot on the bag, looks up for the call, and only then gets to their feet.
 */
export const slideFeet: ClipBuilder = () => {
  const touch = 0.62;
  const z = SLIDE_REACH;
  return {
    duration: 2.44,
    loop: false,
    markers: { plant: 0.27, touch },
    reach: { marker: "touch", with: "footR", before: 0.35, after: 1.6 },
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
      [0.8, 0.05, 0.16, 3.24],
      [1.3, 0.05, 0.18, 3.32],
      [1.55, 0.04, 0.3, 3.42],
      [1.75, 0.03, 0.56, 3.48],
      [2, 0.01, 0.84, 3.54],
      [2.3, ...[0, STAND.pelvis[1], z - 0.42]],
    ],
    hips: [
      [0, ...sprint().hips],
      [0.12, 6, -10, -4],
      [0.27, 20, -50, -14],
      [0.36, 24, -66, -20],
      [touch, 22, -62, -18],
      [0.9, 20, -46, -16],
      [1.3, 16, -30, -12],
      [1.55, 10, 0, -6],
      [1.8, 4, 24, 0],
      [2, 0, 20, 0],
      key(2.35, STAND.hips),
    ],
    chest: [
      [0, ...sprint().chest],
      [0.12, -4, 14, 4],
      [0.27, -14, 18, 10],
      [0.4, -14, 12, 12],
      [touch, -16, 18, 12],
      [0.9, -14, 28, 10],
      [1.3, -12, 34, 8],
      [1.6, -6, 28, 2],
      [2, 0, 16, 0],
      key(2.35, STAND.chest),
    ],
    look: [
      [0, 0, 1.2, 14],
      [0.3, 0, 0.3, 8],
      [0.75, 0, 0.4, 7],
      // Up at the umpire.
      [1.05, 1.6, 1.5, 7],
      [1.5, 1.6, 1.4, 8],
      [2.1, 6, 1.5, 14],
    ],
    armL: [
      [0, sprint().armL],
      [0.16, hand("l", [0.3, -0.12, 0.2], { elbow: [0.5, -0.7, -0.5], turn: 60 })],
      [0.34, hand("l", [0.44, -0.12, 0.08], { elbow: [0.4, -0.8, -0.4], turn: 60, flex: -20 })],
      [touch, hand("l", [0.42, -0.24, 0.06], { elbow: [0.4, -0.8, -0.4], turn: 60, flex: -20 })],
      [0.92, pin("l", [0.38, 0.1, 2.98], { elbow: [0.6, -0.1, -0.8], turn: 80, flex: -60 })],
      [1.5, pin("l", [0.36, 0.1, 3.1], { elbow: [0.6, -0.1, -0.8], turn: 80, flex: -60 })],
      [1.85, hand("l", [0.18, -0.4, 0.22], { turn: 25 })],
      [2.3, standArmL],
    ],
    armR: [
      [0, sprint().armR],
      [0.16, hand("r", [0.34, 0.0, 0.2], { elbow: [0.5, -0.7, -0.4], turn: 40 })],
      [0.34, hand("r", [0.36, 0.2, 0.18], { elbow: [0.6, -0.7, -0.3], turn: 30 })],
      [touch, hand("r", [0.34, 0.04, 0.3], { elbow: [0.6, -0.7, -0.3], turn: 30 })],
      [0.95, hand("r", [0.18, -0.24, 0.34], { turn: 40 })],
      [1.45, hand("r", [0.16, -0.26, 0.34], { turn: 40 })],
      [1.85, hand("r", [0.18, -0.4, 0.22], { turn: 25 })],
      [2.3, standArmR],
    ],
    footL: [
      [0, ...sprint().footL],
      [0.05, 0.05, 0, 0.38, 0, 30],
      [0.09, 0.05, 0, 0.38, -8, 58],
      [0.19, 0.0, 0.05, 1.42, -34, 40, 20, 0.8],
      [0.27, -0.2, 0.09, 2.0, -72, 58, 45, 1],
      [0.34, -0.1, 0.01, 2.54, -78, 60, 58, 1],
      [0.48, -0.16, -0.035, 3.06, -84, 60, 62, 1],
      [touch, -0.16, -0.045, 3.46, -84, 60, 62, 1],
      [0.8, -0.16, -0.055, 3.58, -82, 60, 60, 1],
      [1.3, -0.12, -0.055, 3.62, -74, 56, 54, 1],
      [1.52, -0.02, -0.02, 3.6, -44, 46, 32, 0.8],
      [1.7, 0.06, 0, 3.6, -14, 36, 6, 0.25],
      [1.95, 0.08, 0, 3.6, -8, 24, 0],
      [2.08, 0.12, 0.05, z - 0.32, 8, 12],
      [2.24, 0.16, 0, z - 0.23, 20, 0],
    ],
    footR: [
      [0, ...sprint().footR],
      [0.08, -0.05, 0.36, 0.5, 0, 66],
      [0.16, -0.05, 0.42, 1.55, 0, 10, 0, 0.5],
      [0.27, -0.05, 0.26, 2.72, 0, -22, 0, 0.6],
      [0.34, -0.04, 0.17, 3.16, 0, -28, 0, 0.5],
      [0.48, -0.03, 0.11, 3.67, 4, -30, 0, 0.2],
      [touch, -0.03, 0.1, z, 6, -28],
      [1.3, -0.03, 0.1, z, 4, -20, 0, 0.3],
      [1.6, -0.03, 0.09, z, 0, -2, 0, 0.6],
      [2.06, -0.03, 0.09, z, 0, 10],
      [2.24, -0.12, 0.1, z - 0.18, -8, 12],
      [2.38, -0.15, 0, z - 0.34, -14, 0],
    ],
    gripL: [[0, 0.45]],
    gripR: [[0, 0.45]],
  };
};

/**
 * The same slide with speed to spare: the front foot catches the bag, and what is left of the run
 * lifts the runner onto it, ready to go on.
 */
export const slidePopup: ClipBuilder = (context) => {
  const down = slideFeet(context);
  const touch = down.markers.touch!;
  const z = SLIDE_REACH;
  const until = (keys: Keys, t: number): Keys => keys.filter((row) => row[0] <= t);
  const armsUntil = (keys: readonly ArmKey[], t: number) => keys.filter(([at]) => at <= t);
  return {
    ...down,
    duration: 1.75,
    exit: { x: 0, z: z - 0.42, yaw: 0 },
    pelvis: [
      ...until(down.pelvis, touch),
      [0.74, 0.05, 0.3, 3.3],
      [0.86, 0.04, 0.55, 3.46],
      [1, 0.02, 0.8, 3.58],
      [1.16, 0, 0.92, 3.64],
      [1.6, 0, STAND.pelvis[1], z - 0.42],
    ],
    hips: [
      ...until(down.hips, touch),
      [0.74, 16, -34, -12],
      [0.88, 8, 4, -5],
      [1.02, 2, 18, 0],
      [1.2, 0, 10, 0],
      key(1.65, STAND.hips),
    ],
    chest: [
      ...until(down.chest, touch),
      [0.76, -10, 26, 8],
      [0.92, -4, 24, 2],
      [1.15, 0, 10, 0],
      key(1.65, STAND.chest),
    ],
    look: [
      [0, 0, 1.2, 14],
      [0.3, 0, 0.3, 8],
      [0.7, 0, 0.6, 8],
      [1.2, 6, 1.5, 14],
    ],
    armL: [
      ...armsUntil(down.armL, touch),
      [0.8, hand("l", [0.32, -0.2, 0.24], { elbow: [0.6, -0.6, -0.5], turn: 60 })],
      [1.05, hand("l", [0.24, -0.34, 0.26], { turn: 40 })],
      [1.6, standArmL],
    ],
    armR: [
      ...armsUntil(down.armR, touch),
      [0.8, hand("r", [0.32, -0.12, 0.28], { elbow: [0.6, -0.7, -0.3], turn: 40 })],
      [1.05, hand("r", [0.24, -0.34, 0.24], { turn: 35 })],
      [1.6, standArmR],
    ],
    footL: [
      ...until(down.footL, touch),
      [0.74, -0.08, 0.04, 3.46, -66, 58, 44, 0.9],
      [0.86, 0.04, 0.05, 3.42, -20, 44, 14, 0.3],
      [0.98, 0.13, 0, 3.4, 10, 26, 0],
      [1.14, 0.14, 0, 3.4, 14, 16, 0],
      [1.3, 0.15, 0.06, 3.5, 18, 14, 0],
      [1.46, 0.16, 0, z - 0.23, 20, 0, 0],
    ],
    footR: [
      ...until(down.footR, touch),
      [0.76, -0.03, 0.09, z, 2, -8],
      [0.9, -0.03, 0.09, z, 0, 4],
      [1.34, -0.03, 0.09, z, 0, 12],
      [1.5, -0.1, 0.13, z - 0.16, -8, 12],
      [1.68, -0.15, 0, z - 0.34, -14, 0],
    ],
  };
};

/**
 * Away from the tag: the runner drops onto the right hip and goes by beside the bag, right leg out in
 * front. The left leg trails, bent, and its toes catch the bag as the body passes.
 */
export const slideHook: ClipBuilder = () => {
  const touch = 0.62;
  const z = SLIDE_REACH;
  return {
    duration: 2.44,
    loop: false,
    markers: { plant: 0.27, touch },
    reach: { marker: "touch", with: "footL", before: 0.35, after: 1 },
    exit: { x: -0.3, z: z + 0.12, yaw: 0 },
    pelvis: [
      // Before zero only to carry the runner's speed into the first frame.
      [-0.1, 0, sprint().pelvis[1] + 0.01, -0.72],
      [0, 0, sprint().pelvis[1], 0],
      [0.1, -0.04, 0.8, 0.74],
      [0.18, -0.09, 0.58, 1.32],
      [0.27, -0.26, 0.31, 1.96],
      [0.34, -0.44, 0.18, 2.44],
      [0.48, -0.56, 0.15, 3.26],
      [touch, -0.61, 0.15, 3.94],
      [0.8, -0.63, 0.15, 4.29],
      [1.1, -0.63, 0.16, 4.35],
      [1.4, -0.58, 0.27, 4.3],
      [1.65, -0.48, 0.5, 4.24],
      [1.95, -0.36, 0.8, 4.15],
      [2.3, -0.3, STAND.pelvis[1], z + 0.12],
    ],
    hips: [
      [0, ...sprint().hips],
      [0.12, 0, -8, 6],
      [0.27, 14, -30, 10],
      [0.36, 24, -36, 14],
      [touch, 30, -42, 18],
      [1.1, 28, -40, 16],
      [1.4, 16, -10, 8],
      [1.65, 2, 18, 5],
      [1.95, 0, 20, 0],
      key(2.35, STAND.hips),
    ],
    chest: [
      [0, ...sprint().chest],
      [0.12, 2, 12, -4],
      [0.27, -4, 2, -10],
      [0.4, -12, -4, -4],
      [touch, -14, -2, -4],
      [1.1, -8, 14, -6],
      [1.4, -2, 28, -6],
      [1.7, 2, 24, 0],
      [1.95, 0, 14, 0],
      key(2.35, STAND.chest),
    ],
    look: [
      [0, 0, 1.2, 14],
      [0.3, 1, 0.3, 8],
      // Back at the bag, then up at the umpire.
      [0.8, 1.2, 0.3, 6],
      [1.15, 2.5, 1.5, 7],
      [2, 6, 1.5, 14],
    ],
    armL: [
      [0, sprint().armL],
      [0.16, hand("l", [0.34, -0.06, 0.2], { elbow: [0.5, -0.7, -0.4], turn: 40 })],
      [0.34, hand("l", [0.36, 0.1, 0.2], { elbow: [0.6, -0.7, -0.3], turn: 30 })],
      [touch, hand("l", [0.34, -0.02, 0.28], { elbow: [0.6, -0.7, -0.3], turn: 30 })],
      [1.05, hand("l", [0.22, -0.24, 0.34], { turn: 30 })],
      [1.7, hand("l", [0.16, -0.36, 0.28], { turn: 30 })],
      [2.3, standArmL],
    ],
    armR: [
      [0, sprint().armR],
      [0.16, hand("r", [0.3, -0.12, 0.2], { elbow: [0.5, -0.7, -0.5], turn: 60 })],
      [0.34, hand("r", [0.4, -0.06, 0.12], { elbow: [0.4, -0.8, -0.4], turn: 60, flex: -20 })],
      [touch, hand("r", [0.4, -0.13, 0.02], { elbow: [0.6, -0.3, -0.7], turn: 60, flex: -20 })],
      [0.98, pin("r", [-1.02, 0.15, 4.02], { elbow: [0.6, -0.1, -0.8], turn: 80, flex: -60 })],
      [1.42, pin("r", [-0.98, 0.1, 4.04], { elbow: [0.6, -0.1, -0.8], turn: 80, flex: -60 })],
      [1.8, hand("r", [0.18, -0.4, 0.22], { turn: 25 })],
      [2.3, standArmR],
    ],
    footL: [
      [0, ...sprint().footL],
      [0.05, 0.05, 0, 0.38, 0, 30],
      [0.09, 0.05, 0, 0.4, 4, 60],
      [0.19, 0.07, 0.12, 0.98, 10, 76, 8, 0.7],
      [0.27, 0.08, 0.13, 1.66, 16, 76, 10, 1],
      [0.34, 0.06, 0.09, 2.2, 20, 74, 10, 1],
      [0.48, 0.02, 0.04, 3.08, 24, 70, 10, 1],
      [0.56, 0, 0.02, 3.62, 26, 68, 10, 1],
      [touch, 0, 0.02, z, 26, 66, 10, 1],
      [1.1, 0, 0.01, z, 30, 60, 10, 1],
      [1.4, 0, 0.03, z, 30, 56, 10, 0.8],
      [1.65, 0, 0.09, z, 28, 46, 8, 0.3],
      [1.95, 0, 0.09, z, 22, 24, 0],
      [2.12, -0.08, 0.11, z + 0.14, 20, 14],
      [2.3, -0.14, 0, z + 0.31, 20, 0],
    ],
    footR: [
      [0, ...sprint().footR],
      [0.08, -0.05, 0.36, 0.5, 0, 66],
      [0.16, -0.08, 0.42, 1.55, 0, 10, 0, 0.7],
      [0.27, -0.26, 0.25, 2.76, -4, -22, 0, 0.8],
      [0.34, -0.38, 0.17, 3.22, -6, -28, 0, 0.8],
      [0.48, -0.62, 0.1, 4.04, -8, -28, 0, 0.7],
      [touch, -0.68, 0.08, 4.72, -10, -26, 0, 0.4],
      [0.8, -0.7, 0.05, 5.08, -10, -20, 0, 0.3],
      [1.1, -0.72, 0.04, 5.1, -4, -14, 0, 0.4],
      [1.35, -0.64, 0.05, 4.82, 8, -2, 0, 0.7],
      [1.52, -0.54, 0, 4.5, 2, 12, 0, 0],
      [1.95, -0.54, 0, 4.5, -10, 6],
      [2.16, -0.49, 0.06, 4.34, -12, 10],
      [2.34, -0.45, 0, z + 0.2, -14, 0],
    ],
    gripL: [[0, 0.45]],
    gripR: [[0, 0.45]],
  };
};

/**
 * Headfirst: long, flat dive with the chest up and both hands reaching. The left hand stays on the
 * bag until the call; the right one pushes the runner up.
 */
export const slideHead: ClipBuilder = () => {
  const touch = 0.62;
  const z = SLIDE_REACH;
  const base = z - 1.06;
  return {
    duration: 2.44,
    loop: false,
    markers: { plant: 0.34, touch },
    reach: { marker: "touch", with: "handL", before: 0.35, after: 1.1 },
    exit: { x: 0, z: z - 0.42, yaw: 0 },
    pelvis: [
      // Before zero only to carry the runner's speed into the first frame.
      [-0.1, 0, sprint().pelvis[1] + 0.01, -0.72],
      [0, 0, sprint().pelvis[1], 0],
      [0.1, 0, 0.76, 0.72],
      [0.2, 0, 0.6, 1.36],
      [0.3, 0, 0.36, 1.9],
      [0.38, 0, 0.24, 2.26],
      [0.5, 0, 0.21, 2.66],
      [touch, 0, 0.15, base],
      [0.8, 0, 0.15, base + 0.14],
      [1.35, 0, 0.2, base + 0.18],
      [1.5, 0, 0.43, base + 0.24],
      [1.7, 0, 0.51, base + 0.36],
      [1.98, 0, 0.72, base + 0.5],
      [2.31, 0, STAND.pelvis[1], z - 0.42],
    ],
    hips: [
      [0, ...sprint().hips],
      [0.1, -4, 38, 0],
      [0.2, 0, 66, 0],
      [0.3, 0, 82, 0],
      [0.4, 0, 90, 0],
      [touch, 0, 88, 0],
      [1.35, 0, 82, 0],
      [1.5, 0, 80, 0],
      [1.7, 0, 72, 0],
      [1.98, 0, 40, 0],
      key(2.36, STAND.hips),
    ],
    chest: [
      [0, ...sprint().chest],
      [0.1, 0, 6, 0],
      [0.3, 0, -14, 0],
      [touch, 0, -18, 0],
      [1.35, 0, -18, 0],
      [1.52, 0, 0, 0],
      [1.7, 0, 2, 0],
      key(2.36, STAND.chest),
    ],
    look: [
      [0, 0, 1, 12],
      [0.3, 0, 0.3, 8],
      [1.45, 0, 0.5, 9],
      [2.13, 6, 1.5, 14],
    ],
    armL: [
      [0, sprint().armL],
      [0.2, hand("l", [0.06, 0.24, 0.38], { elbow: [0.8, -0.1, -0.3], turn: 60 })],
      [0.38, hand("l", [0.0, 0.5, 0.18], { elbow: [0.9, 0, -0.4], turn: 60, flex: -20 })],
      [touch, pin("l", [0.03, 0.13, z], { elbow: [0.9, 0.2, -0.4], turn: 70, flex: -20 })],
      [1.62, pin("l", [0.03, 0.135, z], { elbow: [0.7, 0.2, -0.7], turn: 70, flex: -45 })],
      [2, hand("l", [0.14, -0.38, 0.26], { turn: 30 })],
      [2.36, standArmL],
    ],
    armR: [
      [0, sprint().armR],
      [0.2, hand("r", [0.06, 0.24, 0.38], { elbow: [0.8, -0.1, -0.3], turn: 60 })],
      [0.38, hand("r", [0.03, 0.47, 0.14], { elbow: [0.9, 0, -0.4], turn: 60, flex: -20 })],
      [touch, pin("r", [-0.2, 0.12, z - 0.08], { elbow: [0.9, 0.2, -0.4], turn: 70, flex: -20 })],
      [0.85, pin("r", [-0.22, 0.1, z - 0.08], { elbow: [0.9, 0.2, -0.4], turn: 70, flex: -20 })],
      [1.2, pin("r", [-0.26, 0.1, base + 0.64], { elbow: [0.6, 0.2, -0.8], turn: 80, flex: -60 })],
      [1.66, pin("r", [-0.24, 0.1, base + 0.7], { elbow: [0.6, 0.2, -0.8], turn: 80, flex: -60 })],
      [2, hand("r", [0.12, -0.4, 0.25], { turn: 30 })],
      [2.36, standArmR],
    ],
    footL: [
      [0, ...sprint().footL],
      [0.08, 0.05, 0, 0.34, 0, 40],
      [0.16, 0.05, 0.0, 0.42, 0, 76, 0, 0.2],
      [0.28, 0.08, 0.3, 1.12, 0, 95, 0, 1],
      [0.4, 0.1, 0.24, 1.5, 0, 86, 0, 1],
      [0.5, 0.11, 0.15, 1.8, 0, 82, 0, 1],
      [touch, 0.12, -0.03, base - 0.94, 0, 80, 0, 1],
      [0.8, 0.12, -0.065, base - 0.82, 0, 78, 0, 1],
      [1.35, 0.12, -0.065, base - 0.74, 0, 74, 0, 1],
      [1.55, 0.13, 0.2, base - 0.24, 2, 62, 0, 0.8],
      [1.74, 0.14, 0, base + 0.42, 6, 34],
      [1.98, 0.14, 0, base + 0.42, 8, 34],
      [2.17, 0.15, 0.06, base + 0.74, 12, 14],
      [2.36, 0.16, 0, z - 0.23, 20, 0],
    ],
    footR: [
      [0, ...sprint().footR],
      [0.1, -0.05, 0.42, 0.0, 0, 95, 0, 0.8],
      [0.2, -0.07, 0.4, 0.5, 0, 98, 0, 1],
      [0.32, -0.1, 0.34, 1.08, 0, 98, 0, 1],
      [0.44, -0.11, 0.22, 1.62, 0, 88, 0, 1],
      [0.52, -0.12, 0.15, 1.85, 0, 82, 0, 1],
      [touch, -0.12, -0.02, base - 0.93, 0, 80, 0, 1],
      [0.8, -0.12, -0.05, base - 0.82, 0, 80, 0, 1],
      [1.35, -0.12, -0.06, base - 0.78, 0, 76, 0, 1],
      [1.74, -0.13, 0.0, base - 0.12, -4, 70],
      [1.98, -0.14, 0.0, base - 0.12, -6, 66],
      [2.09, -0.15, 0.08, base + 0.36, -10, 34],
      [2.26, -0.15, 0, z - 0.34, -14, 0],
    ],
    gripL: [[0, 0.3]],
    gripR: [[0, 0.3]],
  };
};
