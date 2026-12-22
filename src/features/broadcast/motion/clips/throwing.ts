import { type ArmGoal, hand, joints } from "../arms";
import type { ArmKey } from "../clip";
import type { AuthoredClip } from "./shared";
import { at, key, READY, readyArmL, readyArmR, STAND } from "./shared";

/**
 * Overhand throw shared by infielders, outfielders, the catcher and the pivot. Starts gathered
 * with both hands at the chest at `t0`; the ball leaves at `r`; ends standing at `end`.
 */
export const THROW_STEP = 0.62;

export const throwBody = (t0: number, r: number, end: number): AuthoredClip => {
  const s = (r - t0) / 0.55;
  const b = (seconds: number): number => r - seconds * s;
  const e = (f: number): number => r + (end - r) * f;
  const plant = b(0.12);
  return {
    duration: end,
    loop: false,
    markers: { plant, release: r },
    exit: { x: 0, z: THROW_STEP, yaw: 0 },
    pelvis: [
      [b(0.38), -0.02, 0.88, 0.02],
      [b(0.22), -0.02, 0.86, 0.18],
      [plant, 0, 0.84, 0.38],
      [r, 0.02, 0.87, 0.6],
      [e(0.25), 0.03, 0.88, 0.7],
      at(e(0.9), STAND.pelvis, 0, THROW_STEP),
    ],
    hips: [
      [b(0.38), -72, 4, 2],
      [b(0.22), -76, 2, 4],
      [plant, -42, 4, 1],
      [b(0.05), -6, 9, -2],
      [r, 6, 13, -4],
      [e(0.25), 24, 24, -5],
      key(e(0.9), STAND.hips),
    ],
    chest: [
      [b(0.38), -14, 6, 0],
      [b(0.22), -20, 2, 2],
      [plant, -42, -4, -2],
      [b(0.05), -20, -6, -10],
      [r, 6, 8, -14],
      [e(0.12), 18, 20, -12],
      [e(0.3), 22, 24, -6],
      key(e(0.9), STAND.chest),
    ],
    look: [
      [0, 0, 1.2, 18],
      [end, 0, 1.4, 18],
    ],
    armL: [],
    armR: [],
    footL: [
      at(t0, [0.2, 0, 0.34, -50, 0]),
      [b(0.36), 0.2, 0, 0.34, -50, 10],
      [b(0.24), 0.08, 0.14, 0.66, -44, 4],
      [plant - 0.03 * s, -0.01, 0.03, 0.98, -20, -6],
      [plant, -0.02, 0, 1.02, -12, 0],
      [e(0.5), -0.02, 0, 1.02, -8, 0],
      [e(0.66), 0.08, 0.05, 0.86, 4, 10],
      at(e(0.85), STAND.footL, 0, THROW_STEP),
    ],
    footR: [
      at(t0, [-0.36, 0, 0.06, -62, 16]),
      [b(0.42), -0.28, 0.04, 0.08, -76, 12],
      [b(0.32), -0.18, 0, 0.12, -84, 0],
      [b(0.18), -0.18, 0, 0.12, -78, 26],
      [plant, -0.18, 0, 0.12, -60, 50],
      [r, -0.2, 0.02, 0.2, -36, 70],
      [e(0.15), -0.26, 0.2, 0.42, -20, 70],
      [e(0.35), -0.24, 0.07, 0.74, -12, 20],
      at(e(0.5), STAND.footR, 0, THROW_STEP),
    ],
    gripR: [
      [0, 0.7],
      [r - 0.01, 0.7],
      [r + 0.03, 0.2],
      [end, 0.35],
    ],
  };
};

export const throwArms = (
  t0: number,
  r: number,
  end: number,
  fromL: ArmGoal,
  fromR: ArmGoal,
): { armL: ArmKey[]; armR: ArmKey[] } => {
  const s = (r - t0) / 0.55;
  const b = (seconds: number): number => r - seconds * s;
  const e = (f: number): number => r + (end - r) * f;
  return {
    armL: [
      [t0, fromL],
      [b(0.4), fromL],
      [b(0.24), joints("l", { raise: 70, forward: 26, external: 12, bend: 60, turn: 40 })],
      [b(0.12), joints("l", { raise: 82, forward: 16, external: 8, bend: 40, turn: 55 })],
      [b(0.05), joints("l", { raise: 60, forward: 18, external: 35, bend: 88, turn: 10 })],
      [r, joints("l", { raise: 36, forward: 6, external: 45, bend: 118 })],
      [e(0.35), joints("l", { raise: 34, forward: 10, external: 35, bend: 90 })],
      [e(0.95), readyArmL],
    ],
    armR: [
      [t0, fromR],
      [b(0.4), fromR],
      [b(0.28), hand("r", [0.2, -0.3, 0.1], { elbow: [0.8, -0.2, -0.6], turn: 40 })],
      [b(0.19), joints("r", { raise: 66, forward: -22, external: 20, bend: 74, turn: 50 })],
      [b(0.12), joints("r", { raise: 86, forward: -20, external: 78, bend: 98, turn: 25 })],
      [
        b(0.05),
        joints("r", { raise: 92, forward: -2, external: 156, bend: 96, turn: 5, flex: -30 }),
      ],
      [
        b(0.02),
        joints("r", { raise: 94, forward: 6, external: 142, bend: 60, turn: 0, flex: -20 }),
      ],
      [r, joints("r", { raise: 95, forward: 12, external: 114, bend: 30, turn: 8, flex: 4 })],
      [
        r + 0.03,
        joints("r", { raise: 90, forward: 26, external: 82, bend: 18, turn: 42, flex: 34 }),
      ],
      [
        e(0.16),
        joints("r", { raise: 66, forward: 66, external: 45, bend: 20, turn: 70, flex: 34 }),
      ],
      [
        e(0.32),
        joints("r", { raise: 46, forward: 94, external: 12, bend: 30, turn: 60, flex: 15 }),
      ],
      [e(0.95), readyArmR],
    ],
  };
};

export const throwStart = READY;
