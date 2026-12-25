/** What people away from the ball do while it is live. */
import { hand, joints } from "../arms";
import type { ArmKey } from "../clip";
import { GATHERED } from "./betweenPitcher";
import { gesture, type Neutral } from "./neutral";
import type { ClipBuilder } from "./shared";
import { at, key, still, stillArm } from "./shared";

/** Knees soft, hands off the thighs, up on the balls of the feet: ready to go either way. */
const WATCHING: Neutral = {
  pelvis: [0, 0.9, -0.05],
  hips: [0, 13, 0],
  chest: [0, 9, 0],
  look: [0, 2.2, 18],
  footL: [0.24, 0, 0.12, 16, 6],
  footR: [-0.24, 0, 0.04, -16, 6],
  armL: hand("l", [0.06, -0.36, 0.26], { elbow: [0.6, -0.6, -0.5], turn: 5 }),
  armR: hand("r", [0.05, -0.37, 0.25], { elbow: [0.6, -0.6, -0.5], turn: 5 }),
};

/** Follows the ball: weight from foot to foot, a small step to keep square, hands alive. */
export const fieldWatch: ClipBuilder = ({ style }) => {
  const { pelvis, footL, footR } = WATCHING;
  const s = style > 0.5 ? 1 : -1;
  const [near, far] = s > 0 ? [footL, footR] : [footR, footL];
  const lift = (t: number, row: readonly number[], dz: number): number[][] => [
    [t, ...row],
    [t + 0.17, row[0], 0.05, row[2] + dz / 2, row[3], 14],
    at(t + 0.34, row, 0, dz),
  ];
  const back = (t: number, row: readonly number[], dz: number): number[][] => [
    at(t, row, 0, dz),
    [t + 0.17, row[0], 0.05, row[2] + dz / 2, row[3], 12],
    [t + 0.34, ...row],
  ];
  const nearFoot = [key(0, near), ...lift(0.5, near, 0.12), ...back(2.5, near, 0.12)];
  const farFoot = [key(0, far), ...lift(1.3, far, 0.1), ...back(3.2, far, 0.1)];
  return {
    duration: 4,
    loop: true,
    markers: {},
    pelvis: [
      key(0, pelvis),
      [0.55, -s * 0.07, 0.885, -0.02],
      [1.35, s * 0.07, 0.895, 0.05],
      [2.5, -s * 0.06, 0.885, 0.04],
      [3.25, s * 0.06, 0.895, 0],
      key(4, pelvis),
    ],
    hips: still(WATCHING.hips),
    chest: still(WATCHING.chest),
    look: still(WATCHING.look),
    armL: stillArm(WATCHING.armL),
    armR: stillArm(WATCHING.armR),
    footL: s > 0 ? nearFoot : farFoot,
    footR: s > 0 ? farFoot : nearFoot,
    gripL: [[0, 0.3]],
    gripR: [[0, 0.45]],
    waves: [
      { on: "chest", at: 1, size: 1.4, cycles: 3, phase: style },
      { on: "chest", at: 0, size: 3, cycles: 2, phase: style + 0.3 },
    ],
  };
};

/** Two quick steps toward the ball, ending on watch again. */
export const fieldDrift: ClipBuilder = () => {
  const { footL, footR } = WATCHING;
  const go = 0.8;
  return gesture({
    from: WATCHING,
    move: [0, go],
    duration: 1.15,
    pelvis: [
      [0.2, 0.05, 0.89, 0.04],
      [0.5, -0.04, 0.89, 0.34],
      [0.85, 0.03, 0.885, 0.66],
    ],
    footR: [
      [0.08, ...footR],
      [0.24, -0.23, 0.07, 0.3, -14, 18],
      at(0.4, footR, 0, 0.5),
      at(0.76, footR, 0, 0.5),
      [0.9, -0.24, 0.05, 0.7, -16, 14],
      at(1.04, footR, 0, go),
    ],
    footL: [[0.4, ...footL], [0.58, 0.23, 0.07, 0.5, 14, 18], at(0.76, footL, 0, go)],
  });
};

/** Steps and brings the arm up as if to throw, holds on to the ball, and lets the arm down. */
export const fieldFake: ClipBuilder = () =>
  gesture({
    from: GATHERED,
    duration: 1.5,
    pelvis: [
      [0.22, -0.05, 0.92, 0],
      [0.45, 0, 0.9, 0.12],
      [0.65, 0, 0.9, 0.14],
      [1.0, -0.02, 0.94, 0.06],
    ],
    hips: [
      [0.25, -56, 5, 0],
      [0.45, -44, 6, 0],
      [0.62, -36, 7, 0],
      [0.95, -20, 5, 0],
    ],
    chest: [
      [0.25, -18, 4, 0],
      [0.42, -26, 0, -4],
      [0.56, -8, 5, -8],
      [0.72, -14, 4, -3],
    ],
    footR: [
      [0.04, ...GATHERED.footR],
      [0.14, -0.15, 0.04, 0.03, -45, 12],
      [0.26, -0.16, 0, -0.02, -78, 0],
      [0.98, -0.16, 0, -0.02, -78, 0],
      [1.12, -0.15, 0.05, 0.04, -45, 12],
      [1.26, ...GATHERED.footR],
    ],
    footL: [
      [0.24, ...GATHERED.footL],
      [0.34, 0.1, 0.09, 0.38, -20, 4],
      [0.46, 0.04, 0, 0.5, -20, 0],
      [0.72, 0.04, 0, 0.5, -20, 0],
      [0.85, 0.1, 0.05, 0.34, 0, 10],
      [0.98, ...GATHERED.footL],
    ],
    armL: [
      [0.3, joints("l", { raise: 66, forward: 28, external: 12, bend: 62, turn: 40 })],
      [0.46, joints("l", { raise: 74, forward: 18, external: 10, bend: 44, turn: 50 })],
      [0.7, joints("l", { raise: 48, forward: 24, external: 20, bend: 88, turn: 20 })],
    ],
    armR: [
      [0.2, hand("r", [0.2, -0.28, 0.1], { elbow: [0.8, -0.2, -0.6], turn: 40 })],
      [0.36, joints("r", { raise: 82, forward: -14, external: 62, bend: 88, turn: 30 })],
      [0.48, joints("r", { raise: 88, forward: 0, external: 98, bend: 92, turn: 10 })],
      [0.6, joints("r", { raise: 86, forward: 24, external: 72, bend: 78, turn: 20 })],
      [0.85, hand("r", [0.14, -0.2, 0.26], { elbow: [0.8, -0.5, -0.3], turn: 20 })],
    ],
    gripR: [
      [0.1, 0.7],
      [1.4, 0.7],
    ],
  });

/** In the box by third or first, leaning toward the runner. */
const COACHING = {
  pelvis: [0, 0.93, -0.03],
  hips: [0, 10, 0],
  chest: [0, 8, 0],
  look: [0, 1.3, 14],
  footL: [0.26, 0, 0.24, 14, 0],
  footR: [-0.2, 0, -0.06, -24, 4],
} as const;

/** Keep going: the arm windmills, faster with style. */
export const coachWave: ClipBuilder = ({ style }) => {
  const duration = 1.9 - style * 0.4;
  const turns = 2;
  const steps = turns * 8;
  // Up in front, over the top and down at the side.
  const wave = (angle: number) =>
    hand(
      "l",
      [0.26 - Math.sin(angle) * 0.06, -Math.cos(angle) * 0.4, 0.14 + Math.sin(angle) * 0.28],
      { elbow: [0.6, 0, -1], turn: 30 },
    );
  const swing = Array.from({ length: steps + 1 }, (_, i): ArmKey => {
    const angle = (i / 8) * 2 * Math.PI;
    return [(duration * i) / steps, wave(angle)];
  });
  return {
    duration,
    loop: true,
    markers: {},
    pelvis: still(COACHING.pelvis),
    hips: still(COACHING.hips),
    chest: still(COACHING.chest),
    look: still(COACHING.look),
    footL: still(COACHING.footL),
    footR: still(COACHING.footR),
    armL: swing,
    armR: stillArm(hand("r", [0.12, -0.36, 0.24], { elbow: [0.7, -0.5, -0.5], turn: 10 })),
    gripL: [[0, 0.15]],
    gripR: [[0, 0.4]],
    waves: [
      { on: "chest", at: 0, size: 7, cycles: turns, phase: 0.1 },
      { on: "chest", at: 2, size: 3, cycles: turns, phase: 0.35 },
      { on: "pelvis", at: 1, size: 0.02, cycles: turns, phase: 0.2 },
      { on: "pelvis", at: 0, size: 0.015, cycles: turns, phase: 0.45 },
    ],
  };
};

/** Hold it there: both palms up at the runner, pushing. */
export const coachStop: ClipBuilder = () => {
  const up = (push: number): [ArmKey[1], ArmKey[1]] => {
    const options = { elbow: [0.7, -0.7, -0.1] as const, turn: 75, flex: -62 };
    return [
      hand("l", [0.1, 0.12, 0.3 + push], options),
      hand("r", [0.1, 0.12, 0.3 + push], options),
    ];
  };
  const [[l0, r0], [l1, r1]] = [up(0), up(0.13)];
  return {
    duration: 1.4,
    loop: true,
    markers: {},
    pelvis: still(COACHING.pelvis),
    hips: still(COACHING.hips),
    chest: still(COACHING.chest),
    look: still(COACHING.look),
    footL: still(COACHING.footL),
    footR: still(COACHING.footR),
    armL: [0, 0.35, 0.7, 1.05, 1.4].map((t, i): ArmKey => [t, i % 2 ? l1 : l0]),
    armR: [0, 0.35, 0.7, 1.05, 1.4].map((t, i): ArmKey => [t, i % 2 ? r1 : r0]),
    gripL: [[0, 0]],
    gripR: [[0, 0]],
    waves: [{ on: "chest", at: 1, size: 1.5, cycles: 2, phase: 0.2 }],
  };
};
