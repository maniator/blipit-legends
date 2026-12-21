/** Right-handed fielders: glove on the left (+x), the ball and the throw ahead (+z). */
import { hand } from "../arms";
import { pin } from "../clip";
import type { ClipBuilder } from "./shared";
import {
  at,
  BALL_LOOK,
  DROP,
  GATHER,
  gatherL,
  gatherR,
  idleWaves,
  key,
  READY,
  readyArmL,
  readyArmR,
  still,
  stillArm,
} from "./shared";
import { throwArms, throwBody } from "./throwing";

export const fieldReady: ClipBuilder = () => ({
  duration: 2.6,
  loop: true,
  markers: {},
  pelvis: still(READY.pelvis),
  hips: still(READY.hips),
  chest: still(READY.chest),
  look: still(BALL_LOOK),
  armL: stillArm(readyArmL),
  armR: stillArm(readyArmR),
  footL: still(READY.footL),
  footR: still(READY.footR),
  waves: [...(idleWaves(1) ?? []), { on: "pelvis", at: 1, size: 0.012, cycles: 2, phase: 0.4 }],
});

/** Low, wide base with the glove on the ground out front and the bare hand ready above it. */
export const fieldGround: ClipBuilder = () => {
  const c = 0.5;
  return {
    duration: 1.05,
    loop: false,
    markers: { catch: c },
    reach: { marker: "catch", with: "glove", before: 0.35, after: 0.3 },
    pelvis: [
      key(0, READY.pelvis),
      [0.3, 0, 0.64, -0.14],
      [c, 0, 0.55, -0.1],
      [c + 0.08, 0, 0.56, -0.08],
      key(0.95, GATHER.pelvis),
    ],
    hips: [
      key(0, READY.hips),
      [0.3, 0, 44, 0],
      [c, 0, 52, 0],
      [c + 0.08, -2, 50, 0],
      key(0.95, GATHER.hips),
    ],
    chest: [
      key(0, READY.chest),
      [0.3, 0, 22, 0],
      [c, 0, 28, 0],
      [c + 0.08, 0, 28, 0],
      key(0.95, GATHER.chest),
    ],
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

const throwBase = throwBody(0, 0.55, 1.15);
export const fieldThrow: ClipBuilder = () => ({
  ...throwBase,
  ...throwArms(0, 0.55, 1.15, gatherL, gatherR),
  pelvis: [key(0, GATHER.pelvis), ...throwBase.pelvis],
  hips: [key(0, GATHER.hips), ...throwBase.hips],
  chest: [key(0, GATHER.chest), ...throwBase.chest],
});
