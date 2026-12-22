import type { Vec3 } from "@feat/broadcast/field/geometry";

import { hand } from "../arms";
import type { ArmKey } from "../clip";
import type { Keys } from "../tracks";
import { batArmL, batArmR, batTake, PITCHER, stance } from "./batting";
import { BAT_REST, batWithChest, gesture, inStance } from "./neutral";
import type { AuthoredClip, ClipContext } from "./shared";
import { at } from "./shared";

type Row = readonly number[];
type Trunk = { pelvis: Row; hips: Row; chest: Row };

/** Seconds into the clip at which the ball gets there, as on any other pitch. */
const HIT = 0.62;
/** Until here it is a pitch to hit. Then there is time to turn, and none to get out of the way. */
const SEEN = 0.42;
/** How far from the plate they end up, as after stepping out for any other reason. */
const OUT = 0.75;

/**
 * The body as the ball arrives: hips and front shoulder turned in, back to the pitcher. The same in
 * every reaction, so that where the ball gets them can decide which one it is.
 */
const TURNED: Trunk = {
  pelvis: [-0.03, 0.825, -0.18],
  hips: [-37, 26, 3],
  chest: [-29, 22, 1],
};
/** Knocked by it a moment later: on the arm, the ribs or the back, or on a leg. */
const KNOCKED: Record<"high" | "low", Trunk> = {
  high: { pelvis: [-0.13, 0.86, -0.17], hips: [-44, 10, -7], chest: [-38, -6, -15] },
  low: { pelvis: [-0.17, 0.8, -0.28], hips: [-50, 32, -10], chest: [-20, 24, 9] },
};
/** Folding up around it, already on the way out of the box. */
const CURLED: Trunk = { pelvis: [-0.09, 0.81, -0.24], hips: [-36, 30, 0], chest: [-24, 26, 3] };
/** Someone who won't show it only gives a little. */
const BRACED: Trunk = { pelvis: [-0.07, 0.86, -0.22], hips: [-34, 18, 0], chest: [-24, 15, 2] };

/** Head down and away, behind the front shoulder. */
const TUCKED: Vec3 = [-1.0, 0.45, 1.5];
const GROUND: Vec3 = [0.1, 0, 0.5];
/** Their own front arm. */
const ELBOW: Vec3 = [0.35, 0.95, 0.2];

/** The bat hanging from the front hand, barrel ahead of them just off the ground. */
const HANGS: Row = [0.1, -0.7, 0.7];

/** Between the shoulder and hanging the barrel goes round in front of them, not through them. */
const comesRound = ([x, y, z]: Row): Row => [
  x - 0.06,
  Math.min(1.12, y + 0.24),
  z + 0.2,
  0.15,
  0.45,
  0.88,
];

/** What happens at a moment after the blow. What a beat leaves out goes on as it was. */
interface Beat {
  /** Seconds since the ball got them. */
  after: number;
  body?: Trunk;
  look?: Row;
  footL?: Row;
  footR?: Row;
  /** The free hand, from the back shoulder. */
  free?: ArmKey[1];
  /** How far that hand is closed: 0 open, 1 a fist. */
  grip?: readonly [number];
  /** Grip and direction of the bat; without one it lies on the shoulder and goes with the chest. */
  bat?: Row;
}

/** Seconds after the blow that the top hand lets go of the bat. */
const LETS_GO = 0.18;

interface Reaction {
  part: "high" | "low";
  folds: Trunk;
  beats: readonly Beat[];
  /** Seconds from the blow until they stand at ease; the bat is back on the shoulder a little later. */
  lasts: number;
  /** Where they end up, if not straight back from the plate. */
  ends?: readonly [x: number, z: number];
}

/** From the front foot coming off the ground with the blow to both feet back out of the box. */
const backsOut = (lift: number): Beat[] => [
  // The front foot spins in on its toes with the hip.
  { after: 0, footL: [0.55, 0, 0.09, -14, 18], footR: [-0.36, 0, 0.09, -20, 6] },
  { after: 0.13, footL: [0.4, lift, 0.02, -24, 16] },
  { after: 0.26, footR: [-0.36, 0, 0.09, -24, 8] },
  { after: 0.28, footL: [0.27, 0, -0.08, -18, 0] },
  { after: 0.38, footR: [-0.33, 0.06, -0.2, -26, 14] },
  { after: 0.5, footL: [0.27, 0, -0.08, -18, 0], footR: [-0.26, 0, -0.5, -24, 0] },
  { after: 0.63, footL: [0.26, lift, -0.3, -8, 12] },
  { after: 0.78, footL: [0.22, 0, -0.5, 0, 0] },
];
/** One small step each into standing at ease, the back foot first, from `after` on. */
const settles = (after: number): Beat[] => [
  { after, footR: [-0.26, 0, -0.5, -24, 0] },
  { after: after + 0.18, footR: [-0.22, 0.05, -0.62, -18, 10] },
  { after: after + 0.35, footR: at(0, BAT_REST.footR, 0, -OUT).slice(1) },
  { after: after + 0.45, footL: [0.22, 0, -0.5, 0, 0] },
  { after: after + 0.65, footL: [0.2, 0.05, -0.62, 6, 10] },
  { after: after + 0.82, footL: at(0, BAT_REST.footL, 0, -OUT).slice(1) },
];

const passing = hand("r", [0.02, -0.38, 0.3], { elbow: [0.5, -0.8, -0.3], turn: 15 });
const hanging = hand("r", [0.1, -0.44, 0.16], { elbow: [0.5, -0.7, -0.5] });
const onRibs = hand("r", [-0.36, -0.2, 0.22], { elbow: [0.3, -0.9, 0.35], turn: 20 });
const onThigh = hand("r", [-0.16, -0.44, 0.24], { elbow: [0.6, -0.7, -0.3], turn: 20 });
const onElbow = hand("r", [-0.33, -0.27, 0.24], { elbow: [0.4, -0.9, 0.2], turn: 30 });
const palmUp = hand("r", [0.34, -0.14, 0.32], { elbow: [0.3, -0.9, -0.3], turn: -55 });

/** Bent over the ribs or the back until the breath is there again. */
const foldsUp = (style: number): Reaction => ({
  part: "high",
  folds: CURLED,
  lasts: 2.35,
  beats: [
    ...backsOut(0.07),
    { after: 0.42, free: passing },
    {
      after: 0.6,
      body: { pelvis: [-0.03, 0.87, -0.6], hips: [-22, 24, 0], chest: [-14, 24, 6] },
      look: GROUND,
    },
    { after: 0.66, free: onRibs },
    {
      after: 1.05,
      body: { pelvis: [-0.02, 0.88, -0.62], hips: [-18, 22, 0], chest: [-14, 28 + style * 4, 6] },
    },
    { after: 1.4, look: GROUND },
    {
      after: 1.45,
      body: { pelvis: [0, 0.89, -0.63], hips: [-14, 19, 0], chest: [-8, 20, 2] },
      free: onRibs,
    },
    { after: 1.75, look: PITCHER },
    { after: 2.05, free: hanging },
    ...settles(1.3),
  ],
});

/** A hand on the hip or the thigh, and the leg dragged along. */
const limps = (style: number): Reaction => ({
  part: "low",
  folds: CURLED,
  lasts: 2.35,
  beats: [
    ...backsOut(0.03),
    { after: 0.42, free: passing },
    {
      after: 0.6,
      body: { pelvis: [-0.09, 0.84, -0.6], hips: [-20, 34, -4], chest: [-6, 26, 4] },
      look: GROUND,
    },
    { after: 0.66, free: onThigh },
    {
      after: 1.05,
      body: { pelvis: [-0.07, 0.85, -0.62], hips: [-16, 32, -2], chest: [-6, 30 + style * 4, 4] },
    },
    { after: 1.4, look: GROUND },
    {
      after: 1.45,
      body: { pelvis: [-0.06, 0.86, -0.63], hips: [-12, 29, 0], chest: [0, 22, 2] },
      free: onThigh,
    },
    { after: 1.75, look: PITCHER },
    { after: 2.05, free: hanging },
    ...settles(1.3),
  ],
});

/** Holds the elbow in and looks at it, then shakes the feeling back into the hand. */
const holdsArm = (style: number): Reaction => {
  const shakes = 3 + Math.round(style * 2);
  const bat = (up: number): Row => [0.2, 0.99 + up, -0.24, ...HANGS];
  return {
    part: "high",
    folds: { pelvis: [-0.08, 0.84, -0.22], hips: [-32, 22, 0], chest: [-20, 24, 4] },
    lasts: 2.75,
    beats: [
      ...backsOut(0.06),
      { after: 0.42, free: passing },
      {
        after: 0.62,
        body: { pelvis: [-0.04, 0.9, -0.57], hips: [-18, 13, 0], chest: [-6, 20, 6] },
        look: ELBOW,
        free: onElbow,
      },
      {
        after: 1.25,
        body: { pelvis: [-0.02, 0.9, -0.6], hips: [-14, 14, 0], chest: [-4, 23, 5] },
        look: ELBOW,
        free: onElbow,
        bat: bat(0),
      },
      { after: 1.12, bat: bat(0.02) },
      { after: 1.5, free: hanging },
      ...Array.from({ length: shakes * 2 }, (_, i) => ({
        after: 1.45 + i * 0.09,
        bat: bat(i % 2 ? 0.035 : -0.045),
      })),
      {
        after: 1.95,
        body: { pelvis: [-0.02, 0.93, -0.64], hips: [-6, 8, 0], chest: [-2, 13, 2] },
        look: ELBOW,
      },
      { after: 2.3, look: PITCHER },
      ...settles(1.6),
    ],
  };
};

/** Won't give the pitcher the pleasure: hardly bends, rolls the shoulder once and looks out at him. */
const shrugsOff = (): Reaction => ({
  part: "high",
  folds: BRACED,
  lasts: 1.75,
  beats: [
    ...backsOut(0.05),
    { after: 0.45, free: passing },
    {
      after: 0.62,
      body: { pelvis: [-0.04, 0.92, -0.56], hips: [-18, 9, 0], chest: [-12, 10, 3] },
      look: [6, 1, 3],
    },
    { after: 0.75, free: hanging },
    { after: 0.9, look: PITCHER },
    {
      after: 0.98,
      body: { pelvis: [-0.02, 0.94, -0.62], hips: [-6, 5, 0], chest: [6, 2, -7] },
    },
    {
      after: 1.25,
      body: { pelvis: [-0.01, 0.95, -0.68], hips: [0, 5, 0], chest: [-4, 9, 4] },
    },
    { after: 1.6, look: PITCHER },
    ...settles(0.85),
  ],
});

/** Squares up to the mound with the bat hanging and an open hand: what was that? */
const staresDown = (style: number): Reaction => {
  const squared = (lean: number, yaw = 0): Trunk => ({
    pelvis: [0.11, 0.905, -0.5],
    hips: [44, 4, 0],
    chest: [24 + yaw, lean, 0],
  });
  const bat: Row = [0.42, 0.86, -0.62, 0.7, -0.7, 0.1];
  const until = 2.1 + style * 0.7;
  return {
    part: "high",
    folds: BRACED,
    lasts: until + 1.05,
    beats: [
      ...backsOut(0.05).filter(({ after }) => after < 0.6),
      { after: 0.45, free: passing },
      { after: 0.55, look: PITCHER },
      {
        after: 0.6,
        body: { pelvis: [0, 0.9, -0.42], hips: [-4, 10, 0], chest: [4, 10, 2] },
      },
      { after: 0.64, footL: [0.36, 0.07, -0.2, 20, 10] },
      { after: 0.82, footL: [0.42, 0, -0.36, 52, 0], footR: [-0.26, 0, -0.5, -10, 8] },
      { after: 0.98, footR: [-0.2, 0.05, -0.58, 14, 12], free: hanging },
      { after: 0.95, body: squared(6) },
      { after: 1.1, bat },
      { after: 1.14, footR: [-0.16, 0, -0.64, 34, 0] },
      { after: 1, grip: [0.5] },
      { after: 1.25, free: palmUp, grip: [0.05] },
      { after: 1.45, body: squared(1, 4) },
      { after: 1.75, free: palmUp, grip: [0.05] },
      { after: 2.05, free: hanging, grip: [0.5] },
      {
        after: until,
        body: squared(3),
        look: PITCHER,
        bat,
        footL: [0.42, 0, -0.36, 52, 0],
        footR: [-0.16, 0, -0.64, 34, 0],
      },
      { after: until + 0.2, footL: [0.3, 0.06, -0.5, 34, 12] },
      { after: until + 0.4, footL: at(0, BAT_REST.footL, 0, -OUT).slice(1) },
      { after: until + 0.42, footR: [-0.16, 0, -0.64, 34, 0] },
      { after: until + 0.6, footR: [-0.16, 0.05, -0.7, 10, 10] },
      { after: until + 0.78, footR: at(0, BAT_REST.footR, 0, -OUT).slice(1) },
    ],
  };
};

/** Off the shin or the knee of the front leg: hops away on the other, then tries the foot. */
const hopsAway = (): Reaction => {
  /** Over the leg that still works; `up` is off the ground, `down` into the knee. */
  const over = (z: number, y: number, lean = 26): Trunk => ({
    pelvis: [-0.17, y, z],
    hips: [-24, lean, 4],
    chest: [-10, 18, -2],
  });
  const held = (z: number, y: number): Row => [0.14, y, z + 0.16, -14, 30, 0, 1];
  const stands = (z: number): Row => [-0.22, 0, z, -22, 0];
  const bat = (z: number): Row => [0.34, 0.88, z + 0.12, ...HANGS];
  return {
    part: "low",
    folds: { pelvis: [-0.19, 0.83, -0.16], hips: [-36, 28, 2], chest: [-18, 24, 0] },
    lasts: 3.0,
    beats: [
      { after: 0, footL: [0.55, 0, 0.09, -14, 18], footR: [-0.36, 0, 0.09, -20, 6] },
      { after: 0.16, footL: [0.36, 0.2, 0.06, -20, 26, 0, 1] },
      { after: 0.3, footR: [-0.36, 0, 0.09, -22, 4], footL: held(-0.12, 0.27) },
      { after: 0.42, footR: [-0.29, 0.07, -0.06, -22, 16], body: over(-0.24, 0.9), free: passing },
      { after: 0.54, footR: stands(-0.24), body: over(-0.32, 0.85), look: GROUND },
      {
        after: 0.66,
        footR: stands(-0.24),
        body: over(-0.36, 0.84),
        free: onThigh,
      },
      {
        after: 0.79,
        footR: [-0.21, 0.07, -0.38, -20, 16],
        body: over(-0.46, 0.91, 22),
      },
      { after: 0.91, footR: stands(-0.54), footL: held(-0.52, 0.25), body: over(-0.54, 0.86) },
      { after: 1.02, body: over(-0.57, 0.84, 30) },
      { after: 1.36, bat: bat(-0.56) },
      // On to the toes first, and off again.
      { after: 1.25, footL: held(-0.54, 0.2) },
      { after: 1.5, footL: [0.17, 0, -0.46, -8, 24], body: over(-0.58, 0.88, 22) },
      { after: 1.62, look: GROUND, free: onThigh, footL: [0.17, 0, -0.46, -8, 24] },
      { after: 1.76, footL: [0.17, 0.08, -0.48, -8, 22] },
      { after: 1.95, footL: [0.18, 0, -0.5, -4, 0], footR: stands(-0.54) },
      {
        after: 2.05,
        body: { pelvis: [-0.09, 0.91, -0.62], hips: [-10, 12, 2], chest: [-4, 14, 0] },
        bat: bat(-0.6),
        free: hanging,
      },
      { after: 2.2, look: PITCHER, footR: stands(-0.54) },
      { after: 2.36, footR: [-0.2, 0.05, -0.64, -14, 10] },
      {
        after: 2.52,
        footR: at(0, BAT_REST.footR, 0, -OUT).slice(1),
        footL: [0.18, 0, -0.5, -4, 0],
      },
      { after: 2.66, footL: [0.18, 0.05, -0.6, 4, 10] },
      { after: 2.8, footL: at(0, BAT_REST.footL, 0, -OUT).slice(1) },
    ],
  };
};

/** It takes the leg away: down on the back knee, head hanging, and up again when it lets go. */
const goesDown = (style: number): Reaction => {
  const kneels = (nod: number): Trunk => ({
    pelvis: [-0.04, 0.49, -0.46],
    hips: [-16, 14, 0],
    chest: [-6, 24 + nod, 3],
  });
  const bat: Row = [0.42, 0.62, -0.2, 0.2, -0.68, 0.7];
  const footL: Row = [0.27, 0, -0.08, -18, 0];
  const footR: Row = [-0.18, 0, -0.86, -12, 68];
  const up = 2.2 + style * 0.8;
  return {
    part: "low",
    folds: CURLED,
    lasts: up + 1.35,
    beats: [
      ...backsOut(0.04).filter(({ after }) => after < 0.3),
      { after: 0.4, footR: [-0.3, 0.07, -0.3, -20, 40], free: passing },
      { after: 0.56, footL, footR },
      {
        after: 0.5,
        body: { pelvis: [-0.07, 0.68, -0.36], hips: [-24, 24, 0], chest: [-14, 26, 3] },
        look: GROUND,
      },
      { after: 0.74, footL, body: kneels(6), free: onThigh },
      { after: 1.15, bat },
      { after: 1.2, body: kneels(14 + style * 6) },
      { after: 1.8, body: kneels(4), look: GROUND },
      {
        after: up - 0.1,
        footL,
        footR,
        body: kneels(10),
        free: onThigh,
        bat,
        look: [0.4, 0.5, 2.5],
      },
      {
        after: up + 0.3,
        body: { pelvis: [0.02, 0.72, -0.4], hips: [-10, 30, 0], chest: [-4, 24, 2] },
        footR: [-0.18, 0, -0.86, -12, 52],
      },
      { after: up + 0.5, footR: [-0.2, 0.09, -0.74, -8, 24] },
      {
        after: up + 0.68,
        body: { pelvis: [-0.02, 0.9, -0.52], hips: [-6, 14, 0], chest: [-2, 16, 1] },
        footR: at(0, BAT_REST.footR, 0, -OUT).slice(1),
        footL,
        free: hanging,
        bat: [0.36, 0.88, -0.36, ...HANGS],
        look: PITCHER,
      },
      { after: up + 0.88, footL: [0.24, 0.05, -0.38, -4, 12] },
      { after: up + 1.06, footL: at(0, BAT_REST.footL, 0, -OUT).slice(1) },
    ],
  };
};

/**
 * Leans so far out of the way that the feet stay behind: sits down hard, a hand on the ground and
 * the bat still in the other, as in photographs of hit batters, and gets up when the breath is back.
 */
const sitsDown = (style: number): Reaction => {
  const footL: Row = [0.27, 0, -0.08, -18, 0];
  const footR: Row = [-0.18, 0, -0.1, -14, 0];
  const sits = (back: number, nod: number): Trunk => ({
    pelvis: [0, 0.15, -0.74],
    hips: [-12, -back, 5],
    chest: [-10, nod, 9],
  });
  const propped = hand("r", [0.14, -0.4, -0.24], {
    elbow: [0.5, -0.1, -0.9],
    turn: 50,
    flex: -50,
  });
  const bat: Row = [0.3, 0.46, -0.52, 0.72, 0.5, 0.3];
  const up = 2.1 + style * 0.8;
  return {
    part: "high",
    folds: { pelvis: [-0.06, 0.74, -0.36], hips: [-32, 8, -2], chest: [-22, 18, 0] },
    lasts: up + 1.75,
    beats: [
      { after: 0, footL: [0.55, 0, 0.09, -14, 18], footR: [-0.36, 0, 0.09, -20, 6] },
      { after: 0.13, footL: [0.4, 0.06, 0.02, -24, 16] },
      { after: 0.22, footR: [-0.36, 0, 0.09, -22, 6] },
      { after: 0.28, footL },
      { after: 0.34, footR: [-0.26, 0.05, -0.02, -18, 6] },
      { after: 0.46, footR, free: passing },
      {
        after: 0.45,
        body: { pelvis: [-0.03, 0.46, -0.6], hips: [-22, -6, 0], chest: [-14, 20, 2] },
        look: GROUND,
      },
      { after: 0.6, free: propped },
      { after: 0.64, body: sits(26, 22) },
      { after: 0.8, body: sits(32, 6), look: [0.4, 0.3, 1.5] },
      { after: 1.1, bat },
      { after: 1.3, body: sits(28, 18 + style * 6), look: [0.2, 0, 0.3] },
      { after: 1.75, body: sits(30, 8), look: PITCHER },
      {
        after: up,
        body: sits(26, 12),
        look: GROUND,
        free: propped,
        bat,
        footL,
        footR,
      },
      // The weight goes forward over the feet, a push from the hand, and up.
      {
        after: up + 0.4,
        body: { pelvis: [0.02, 0.34, -0.5], hips: [-10, 24, 0], chest: [-6, 28, 2] },
        free: hand("r", [0.12, -0.5, 0.06], { elbow: [0.6, -0.3, -0.7], turn: 30 }),
      },
      { after: up + 0.45, bat: [0.42, 0.5, -0.02, 0.35, 0.25, 0.9] },
      {
        after: up + 0.75,
        body: { pelvis: [0.02, 0.64, -0.32], hips: [-8, 36, 0], chest: [-4, 22, 2] },
        bat: [0.42, 0.64, 0.12, 0.2, -0.45, 0.85],
        free: onThigh,
      },
      { after: up + 1, footR, footL },
      {
        after: up + 1.1,
        body: { pelvis: [0.01, 0.9, -0.36], hips: [-4, 16, 0], chest: [-4, 16, 2] },
        bat: [0.36, 0.88, -0.12, ...HANGS],
        free: hanging,
        look: PITCHER,
      },
      { after: up + 1.12, footR: [-0.18, 0.07, -0.4, -14, 14] },
      { after: up + 1.3, footR: at(0, BAT_REST.footR, 0, -OUT).slice(1), footL },
      { after: up + 1.46, footL: [0.23, 0.06, -0.4, -6, 14], bat: [0.36, 0.9, -0.5, ...HANGS] },
      { after: up + 1.62, footL: at(0, BAT_REST.footL, 0, -OUT).slice(1) },
    ],
  };
};

/**
 * Takes one for the team and is glad of it. As a hitter did in a filmed high school game: hands
 * pulled in to the belly, one look at the arm, and straight on out of the box, shouting to the
 * dugout with a fist up.
 */
const firesUp = (): Reaction => {
  const ends = [0.62, -0.5] as const;
  const fist = hand("r", [0.14, 0.26, 0.28], { elbow: [0.6, -0.7, 0.1], turn: -10 });
  const pumped = hand("r", [0.16, -0.16, 0.3], { elbow: [0.6, -0.7, -0.4], turn: -10 });
  const bat = (x: number, z: number): Row => [x + 0.3, 0.9, z + 0.16, ...HANGS];
  return {
    part: "high",
    folds: { pelvis: [-0.02, 0.86, -0.12], hips: [-24, 14, 0], chest: [-18, 20, 3] },
    lasts: 2.75,
    ends,
    beats: [
      { after: 0, footL: [0.55, 0, 0.09, -14, 18], footR: [-0.36, 0, 0.09, -20, 6] },
      { after: 0.13, footL: [0.5, 0.05, 0.07, -12, 18] },
      { after: 0.24, footL: [0.45, 0, 0.06, -8, 4], footR: [-0.36, 0, 0.09, -20, 10] },
      { after: 0.38, look: ELBOW },
      { after: 0.44, free: passing, footR: [-0.12, 0.08, -0.06, -6, 24] },
      {
        after: 0.55,
        body: { pelvis: [0.2, 0.92, -0.08], hips: [2, 9, 0], chest: [-2, 12, 0] },
        look: ELBOW,
      },
      { after: 0.62, footR: [0.12, 0, -0.18, 6, 0], footL: [0.45, 0, 0.06, -4, 8] },
      { after: 0.8, footL: [0.58, 0.08, -0.08, 8, 20], look: [5, 1.7, 9], free: fist, grip: [1] },
      { after: 0.98, footL: [0.72, 0, -0.26, 14, 0], footR: [0.12, 0, -0.18, 8, 14], free: pumped },
      {
        after: 1.05,
        body: { pelvis: [0.46, 0.93, -0.26], hips: [16, 5, 0], chest: [6, 10, -2] },
        bat: bat(0.46, -0.26),
      },
      { after: 1.16, footR: [0.24, 0.08, -0.36, 10, 22], free: fist },
      { after: 1.34, footR: [0.4, 0, -0.5, 12, 0], free: pumped },
      {
        after: 1.5,
        body: { pelvis: [0.58, 0.94, -0.42], hips: [14, 3, 0], chest: [8, -3, 0] },
        bat: bat(0.58, -0.42),
        free: fist,
      },
      { after: 1.8, look: [5, 1.7, 9], free: fist, footL: [0.72, 0, -0.26, 14, 0] },
      { after: 1.98, footL: [0.76, 0.05, -0.4, 10, 12] },
      { after: 2.14, footL: at(0, BAT_REST.footL, ...ends).slice(1) },
      {
        after: 2.1,
        body: { pelvis: [0.6, 0.945, -0.48], hips: [8, 4, 0], chest: [2, 6, 0] },
        bat: bat(0.6, -0.46),
      },
      { after: 1.9, grip: [1] },
      { after: 2.2, free: hanging, grip: [0.5], footR: [0.4, 0, -0.5, 12, 0] },
      { after: 2.36, footR: [0.5, 0.05, -0.5, 4, 10] },
      { after: 2.52, footR: at(0, BAT_REST.footR, ...ends).slice(1) },
    ],
  };
};

/**
 * The pitch gets the batter. They stride as if to hit it, see it late, turn the front shoulder and
 * the back into it and take the blow. The rest depends on where it got them and on who they are.
 */
const plunked = (
  { style, side }: ClipContext,
  { part, folds, beats, lasts, ends = [0, -OUT] }: Reaction,
): AuthoredClip => {
  const from = inStance(style);
  const stands = stance(style);
  const take = batTake({ style, side });
  const strides = (keys: Keys): Keys => keys.filter(([t]) => t > 0 && t <= SEEN);
  const blow: Beat[] = [
    { after: 0, body: TURNED },
    { after: 0.08, body: KNOCKED[part] },
    { after: 0.28, body: folds },
  ];
  const all = [...blow, ...beats].sort((a, b) => a.after - b.after);
  const rows = (pick: (beat: Beat) => Row | undefined): Keys =>
    all.flatMap((beat) => {
      const row = pick(beat);
      return row ? [[HIT + beat.after, ...row]] : [];
    });
  // The hands stay where they were at the shoulder, so the bat goes round with the chest.
  const carried = blow.map(({ after, body }) => [
    HIT + after,
    ...batWithChest(stands.bat, stands, body!),
  ]);
  const hangs = rows(({ bat }) => bat);
  const onShoulder = all.filter(({ after, body }) => after >= 0.55 && body);
  return gesture({
    from,
    to: BAT_REST,
    move: ends,
    duration: HIT + lasts + 0.55,
    markers: { plant: 0.41, contact: HIT },
    sway: 0.4,
    pelvis: [
      ...strides(take.pelvis),
      ...rows(({ body }) => body?.pelvis),
      [HIT + lasts, ends[0], 0.95, ends[1] - 0.02],
    ],
    hips: [...strides(take.hips), ...rows(({ body }) => body?.hips), [HIT + lasts, 4, 7, 0]],
    chest: [...strides(take.chest), ...rows(({ body }) => body?.chest), [HIT + lasts, -4, 10, 1]],
    look: [
      [SEEN, ...PITCHER],
      [HIT - 0.08, 1.7, 0.8, 1.6],
      [HIT + 0.06, ...TUCKED],
      [HIT + 0.24, ...TUCKED],
      ...rows(({ look }) => look),
    ],
    footL: [...strides(take.footL), ...rows(({ footL }) => footL)],
    footR: [[SEEN, ...stands.footR], ...rows(({ footR }) => footR)],
    bat: [
      ...strides(take.bat as Keys).filter(([t]) => t < SEEN - 0.02),
      ...carried,
      ...onShoulder
        .filter(({ after }) => !hangs.length || HIT + after < hangs[0][0] - 0.4)
        .map(({ after, body }) => [
          HIT + after,
          ...batWithChest(BAT_REST.bat as Row, BAT_REST, body!),
        ]),
      ...(hangs.length
        ? [
            [hangs[0][0] - 0.2, ...comesRound(hangs[0].slice(1))],
            ...hangs,
            [HIT + lasts + 0.05, ...comesRound(hangs[hangs.length - 1].slice(1))],
          ]
        : []),
    ],
    armL: [
      [HIT + 0.25, batArmL],
      [HIT + 0.65, BAT_REST.armL],
    ],
    armR: [
      [HIT + LETS_GO, batArmR],
      ...all.flatMap(({ after, free }): ArmKey[] => (free ? [[HIT + after, free]] : [])),
    ],
    gripR: [
      [HIT + LETS_GO, 1],
      [HIT + LETS_GO + 0.22, 0.3],
      [HIT + 0.7, 0.5],
      ...rows(({ grip }) => grip),
    ],
    onBat: [
      [HIT + LETS_GO, 1, 1],
      [HIT + LETS_GO + 0.18, 1, 0],
    ],
  });
};

type PlunkedClip = (context: ClipContext) => AuthoredClip;
export const batPlunkedHigh: PlunkedClip = (c) => plunked(c, foldsUp(c.style));
export const batPlunkedLow: PlunkedClip = (c) => plunked(c, limps(c.style));
export const batPlunkedArm: PlunkedClip = (c) => plunked(c, holdsArm(c.style));
export const batPlunkedTough: PlunkedClip = (c) => plunked(c, shrugsOff());
export const batPlunkedStare: PlunkedClip = (c) => plunked(c, staresDown(c.style));
export const batPlunkedHop: PlunkedClip = (c) => plunked(c, hopsAway());
export const batPlunkedKnee: PlunkedClip = (c) => plunked(c, goesDown(c.style));
export const batPlunkedFall: PlunkedClip = (c) => plunked(c, sitsDown(c.style));
export const batPlunkedFired: PlunkedClip = (c) => plunked(c, firesUp());
