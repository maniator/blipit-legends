import { hand, joints } from "../arms";
import { pin } from "../clip";
import { rise } from "../recorded/fielding";
import type { Keys } from "../tracks";
import { DEG } from "../vec";
import type { AuthoredClip, ClipBuilder } from "./shared";
import {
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

/** On the bag and facing the thrower: tall, knees soft, the open glove up as a target. */
const TARGET = {
  pelvis: [0, 0.88, 0.2],
  hips: [0, 12, 0],
  chest: [0, 8, 0],
  footL: [0.16, 0, 0.42, 8, 0],
  footR: [-0.06, 0.02, 0.0, -36, 14],
} as const;
const targetL = hand("l", [-0.02, -0.04, 0.44], { elbow: [0.7, -0.7, 0], turn: 0, flex: -35 });
const targetR = hand("r", [0.02, -0.2, 0.34], { elbow: [0.7, -0.6, -0.3], turn: -20 });

export const fieldTarget: ClipBuilder = ({ style }) => ({
  ...heldReady(style, 0.3),
  pelvis: still(TARGET.pelvis),
  hips: still(TARGET.hips),
  chest: still(TARGET.chest),
  look: still(BALL_LOOK),
  armL: stillArm(targetL),
  armR: stillArm(targetR),
  footL: still(TARGET.footL),
  footR: still(TARGET.footR),
  waves: [{ on: "chest", at: 1, size: 0.8, cycles: 3 }],
});

/** Foot on the bag (the origin), long step toward the throw, glove at full reach. */
export const fieldStretchFirst: ClipBuilder = () => {
  const c = 0.62;
  return {
    duration: 1.5,
    loop: false,
    markers: { catch: c, touch: 0.12 },
    touch: "footR",
    reach: { marker: "catch", with: "glove", before: 0.35, after: 0.25 },
    pelvis: [
      key(0, TARGET.pelvis),
      [0.18, 0, 0.86, 0.22],
      [0.4, 0.02, 0.68, 0.52],
      [c, 0.03, 0.5, 0.74],
      [c + 0.12, 0.03, 0.5, 0.74],
      [1.1, 0.02, 0.8, 0.56],
      [1.45, 0, STAND.pelvis[1], 0.55],
    ],
    hips: [
      key(0, TARGET.hips),
      [0.4, -14, 18, 0],
      [c, -26, 24, 0],
      [c + 0.12, -26, 22, 0],
      [1.1, -6, 14, 0],
      key(1.45, STAND.hips),
    ],
    chest: [
      key(0, TARGET.chest),
      [0.4, -6, 14, 0],
      [c, -12, 24, 0],
      [c + 0.12, -10, 20, 0],
      key(1.45, STAND.chest),
    ],
    look: still(BALL_LOOK),
    armL: [
      [0, targetL],
      [0.4, pin("l", [0.05, 1.0, 1.05], { elbow: [0.7, -0.7, 0], turn: 0, flex: -35 })],
      [c, pin("l", [0.03, 0.98, 1.6], { elbow: [0.6, -0.8, 0], turn: 10, flex: -38 })],
      [c + 0.12, pin("l", [0.03, 0.96, 1.5], { elbow: [0.6, -0.8, 0], turn: 10, flex: -10 })],
      [1.05, gatherL],
      [1.45, readyArmL],
    ],
    armR: [
      [0, targetR],
      [0.4, hand("r", [0.2, -0.3, 0.1], { elbow: [0.6, -0.3, -0.7], turn: 30 })],
      [c, hand("r", [0.32, -0.28, -0.06], { elbow: [0.6, 0, -0.8], turn: 40 })],
      [1.05, gatherR],
      [1.45, readyArmR],
    ],
    footL: [
      key(0, TARGET.footL),
      [0.2, 0.16, 0, 0.42, 8, 14],
      [0.36, 0.12, 0.12, 0.94, 4, -4],
      [0.5, 0.08, 0, 1.42, 4, 0],
      [0.9, 0.08, 0, 1.42, 4, 0],
      [1.08, 0.12, 0.08, 1.0, 8, 12],
      [1.26, 0.15, 0, 0.67, 12, 0],
    ],
    footR: [
      key(0, TARGET.footR),
      [0.25, -0.06, 0.02, 0.0, -40, 24],
      [c, -0.06, 0.02, 0.0, -60, 64],
      [0.95, -0.06, 0.02, 0.0, -56, 56],
      [1.15, -0.12, 0.08, 0.36, -30, 30],
      [1.32, -0.15, 0, 0.63, -14, 0],
    ],
    exit: { x: 0, z: 0.55, yaw: 0 },
  };
};

/** Straddle the base, take the ball and sweep the glove down onto the runner. */
export const fieldTag: ClipBuilder = () => {
  const c = 0.36;
  const touch = 0.68;
  /** The body is down before the glove is: legs that drop at the last moment look like a fall. */
  const down = 0.62;
  return {
    duration: 1.4,
    loop: false,
    markers: { catch: c, touch },
    reach: { marker: "touch", with: "glove", before: 0.2, after: 0.25 },
    pelvis: [
      key(0, READY.pelvis),
      [c, 0, 0.7, -0.1],
      [down, 0.04, 0.46, -0.1],
      [touch + 0.14, 0.04, 0.46, -0.1],
      [1.1, 0, 0.88, -0.02],
      key(1.4, STAND.pelvis),
    ],
    hips: [
      key(0, READY.hips),
      [c, 0, 26, 0],
      [down, 10, 40, 0],
      [touch + 0.14, 10, 40, 0],
      [1.1, 0, 12, 0],
      key(1.4, STAND.hips),
    ],
    chest: [
      key(0, READY.chest),
      [c, 0, 14, 0],
      [down, 8, 24, -6],
      [touch + 0.14, 8, 24, -6],
      [1.1, 0, 6, 0],
      key(1.4, STAND.chest),
    ],
    look: [
      [0, ...BALL_LOOK],
      [c, 0, 1.1, 1.4],
      [touch, 0.25, 0.1, 0.7],
      [0.9, 0.2, 0.3, 1],
      [1.3, 4, 1.6, 8],
    ],
    armL: [
      [0, readyArmL],
      [c - 0.08, hand("l", [0.0, -0.1, 0.42], { elbow: [0.7, -0.7, 0], turn: 0, flex: -35 })],
      [c, hand("l", [0.0, -0.1, 0.4], { elbow: [0.7, -0.7, 0], turn: 0, flex: -30 })],
      [touch, pin("l", [0.24, 0.3, 0.48], { ...DROP, turn: 10, flex: 10 })],
      [touch + 0.12, pin("l", [0.22, 0.32, 0.44], { ...DROP, turn: 10, flex: 15 })],
      [0.98, joints("l", { raise: 95, forward: 60, external: 75, bend: 80, flex: 20 })],
      [1.4, gatherL],
    ],
    armR: [
      [0, readyArmR],
      [c, hand("r", [-0.04, -0.12, 0.36], { elbow: [0.7, -0.7, 0] })],
      [touch, hand("r", [-0.02, -0.24, 0.27], { elbow: [0.7, -0.65, -0.2], turn: 10 })],
      [1.4, gatherR],
    ],
    footL: [
      key(0, READY.footL),
      [0.95, ...READY.footL],
      [1.1, 0.26, 0.05, 0.12, 14, 10],
      key(1.25, STAND.footL),
    ],
    footR: [
      key(0, READY.footR),
      [1.15, ...READY.footR],
      [1.27, -0.25, 0.05, 0.07, -14, 10],
      key(1.4, STAND.footR),
    ],
  };
};

/** Keys turned to the left about the bag by as much as `by` says, headings included. */
const turned = (
  keys: Keys,
  by: (t: number) => number,
  { spot, heading }: { spot: boolean; heading?: number },
): Keys =>
  keys.map(([t, ...row]) => {
    const angle = by(t);
    const next = [...row];
    if (spot) {
      next[0] = row[0] * Math.cos(angle) + row[2] * Math.sin(angle);
      next[2] = row[2] * Math.cos(angle) - row[0] * Math.sin(angle);
    }
    if (heading !== undefined) next[heading] += angle / DEG;
    return [t, ...next];
  });

/** Comes round from where the ball was caught to where it is thrown; each foot in its own step. */
const turning = (clip: AuthoredClip, turn: number, [t0, r]: readonly [number, number]) => {
  if (!turn || !clip.exit) return clip;
  const before = (seconds: number): number => r - (seconds * (r - t0)) / 0.55;
  const over = (from: number, to: number) => (t: number) => turn * rise(t, from, to);
  const body = over(t0 - 0.1, before(0.2));
  // The front foot already opens toward the throw in the step taken at the catch.
  const front = (t: number): number =>
    turn * (0.4 * rise(t, 0.12, t0) + 0.6 * rise(t, before(0.42), before(0.15)));
  const { x, z } = clip.exit;
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  return {
    ...clip,
    exit: { x: x * c + z * s, z: z * c - x * s, yaw: turn },
    pelvis: turned(clip.pelvis, body, { spot: true }),
    hips: turned(clip.hips, body, { spot: false, heading: 0 }),
    look: turned(clip.look, over(t0 - 0.1, before(0.35)), { spot: true }),
    footL: turned(clip.footL, front, { spot: true, heading: 3 }),
    footR: turned(clip.footR, over(t0, before(0.32)), { spot: true, heading: 3 }),
  };
};

/** Double-play turn: catch, drag across the bag at the origin, turn to the next base and throw. */
export const fieldPivot: ClipBuilder = ({ turn = 0 }) => {
  const c = 0.22;
  const start = 0.34;
  const release = 0.86;
  const body = throwBody(start, release, 1.65);
  const arms = throwArms(start, release, 1.65, gatherL, gatherR);
  const straight: AuthoredClip = {
    ...body,
    reach: { marker: "catch", with: "glove", before: 0.2, after: 0.12 },
    markers: { ...body.markers, catch: c, touch: start },
    touch: "footR",
    pelvis: [key(0, READY.pelvis), [c, 0, 0.84, -0.06], key(start, GATHER.pelvis), ...body.pelvis],
    hips: [key(0, READY.hips), [c, -8, 18, 0], key(start, GATHER.hips), ...body.hips],
    chest: [key(0, READY.chest), [c, -4, 10, 0], key(start, GATHER.chest), ...body.chest],
    armL: [
      [0, readyArmL],
      [c, hand("l", [-0.06, -0.12, 0.38], { elbow: [0.7, -0.7, 0], turn: 0, flex: -30 })],
      ...arms.armL,
    ],
    armR: [
      [0, readyArmR],
      [c, hand("r", [-0.02, -0.12, 0.36], { elbow: [0.7, -0.7, 0], turn: 0, flex: -20 })],
      ...arms.armR,
    ],
    footL: [key(0, READY.footL), [0.12, 0.3, 0.04, 0.2, -20, 8], ...body.footL],
    footR: [
      key(0, READY.footR),
      [0.1, ...READY.footR],
      [0.2, -0.36, 0.03, 0.05, -40, 14],
      ...body.footR,
    ],
  };
  return turning(straight, turn, [start, release]);
};
