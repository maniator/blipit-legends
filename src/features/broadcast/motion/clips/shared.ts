import type { Vec3 } from "@feat/broadcast/field/geometry";

import { hand } from "../arms";
import type { ArmKey, Clip } from "../clip";
import type { Keys } from "../tracks";

/** What a clip may depend on. Everything is authored right-handed; `side` is for real asymmetry. */
export interface ClipContext {
  style: number;
  side: "L" | "R";
  /** Contact point in the authored (right-handed) frame. */
  target?: Vec3;
}
export interface MotionExit {
  x: number;
  z: number;
  yaw: number;
}
export type ContactKind = "glove" | "throwing" | "bat" | "footL" | "footR" | "handL";

export interface AuthoredClip extends Clip {
  /** Where the actor's origin ends up; the next motion starts from there. */
  exit?: MotionExit;
  /** The marker whose contact point `target` moves, and what makes the contact. */
  /** What makes contact at the `touch` marker when no target moves it. */
  touch?: ContactKind;
  reach?: {
    marker: "catch" | "contact" | "touch";
    with: ContactKind;
    before: number;
    after: number;
  };
}
export type ClipBuilder = (context: ClipContext) => AuthoredClip;

/** Relaxed standing, used wherever a motion returns to neutral: weight on the right leg. */
export const STAND = {
  pelvis: [-0.045, 0.982, 0.01],
  hips: [4, 1, -4],
  chest: [-3, 5, 5],
  look: [0, 1.5, 15],
  footL: [0.16, 0, 0.19, 20, 0],
  footR: [-0.15, 0, 0.08, -14, 0],
} as const;
/** Arms hang by their own weight: close to the thighs, elbows soft, hands a little in front. */
export const standArmL = hand("l", [0.075, -0.485, 0.08], { elbow: [0.4, -0.1, -1], turn: 25 });
export const standArmR = hand("r", [0.045, -0.49, 0.1], { elbow: [0.35, -0.1, -1], turn: 35 });

/** Athletic ready position: weight on the balls of the feet, hands out in front. */
export const READY = {
  pelvis: [0, 0.8, -0.13],
  hips: [0, 30, 0],
  chest: [0, 14, 0],
  look: [0, 1, 18],
  footL: [0.36, 0, 0.12, 16, 6],
  footR: [-0.36, 0, 0.06, -16, 6],
} as const;
export const readyArmL = hand("l", [0.0, -0.3, 0.36], { elbow: [0.7, -0.6, -0.3], turn: -35 });
export const readyArmR = hand("r", [0.0, -0.3, 0.36], { elbow: [0.7, -0.6, -0.3], turn: -35 });

/** Shift a posture row to another spot on the ground. */
export const at = (t: number, row: readonly number[], dx = 0, dz = 0): number[] => [
  t,
  row[0] + dx,
  row[1],
  row[2] + dz,
  ...row.slice(3),
];
export const key = (t: number, row: readonly number[]): number[] => [t, ...row];

export const still = (row: readonly number[]): Keys => [[0, ...row]];
export const stillArm = (goal: ArmKey[1]): readonly ArmKey[] => [[0, goal]];

/** Breathing and slow weight shift that keep an idle athlete alive. */
export const idleWaves = (size = 1, seed = 0): Clip["waves"] => [
  { on: "chest", at: 1, size: 0.9 * size, cycles: 2, phase: seed },
  { on: "pelvis", at: 1, size: 0.003 * size, cycles: 2, phase: seed + 0.2 },
  { on: "pelvis", at: 0, size: 0.012 * size, cycles: 1, phase: seed + 0.4 },
  { on: "hips", at: 2, size: 0.9 * size, cycles: 1, phase: seed + 0.4 },
  { on: "chest", at: 2, size: -0.8 * size, cycles: 1, phase: seed + 0.4 },
  { on: "chest", at: 0, size: 1.5 * size, cycles: 1, phase: seed + 0.7 },
];

/** After the ball is in the glove: hands meet at the chest and the body gathers. */
export const GATHER = {
  pelvis: [0, 0.87, -0.02],
  hips: [-30, 14, 0],
  chest: [-10, 12, 0],
};
export const gatherL = hand("l", [-0.14, -0.2, 0.28], {
  elbow: [0.7, -0.7, -0.1],
  turn: 15,
  flex: 20,
});
export const gatherR = hand("r", [-0.1, -0.2, 0.26], {
  elbow: [0.7, -0.7, -0.1],
  turn: 15,
  flex: 25,
});

export const BALL_LOOK = [0, 1, 18] as const;
/** Elbow direction of a glove working near the ground. */
export const DROP = { elbow: [0.6, -0.5, -0.5] as const };
