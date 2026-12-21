import { hand } from "../arms";
import { pin } from "../clip";
import { recordedTake } from "../recorded/people";
import { buildTrack, sampleTrack } from "../tracks";
import { batArmL, batArmR, PITCHER } from "./batting";
import { BAT_REST, batWithChest, gesture, inStance } from "./neutral";
import type { ClipBuilder } from "./shared";
import { at, key, stillArm } from "./shared";

const OUT = 0.75;
type Row = readonly number[];
const REST_BAT = BAT_REST.bat as Row;

/** The barrel by the ankles, the arm straight. */
const HANGING: Row = [0.27, 0.86, 0.2, -0.12, -0.72, 0.68];
const HALFWAY: Row = [0.24, 1.0, 0.38, 0.05, 0.3, 0.95];

/** Where the bat is, before the body moves: on the shoulder, or let down for a while. */
const batPath = (up: number, down: number): ((t: number) => Row) => {
  const track = buildTrack([
    key(0, REST_BAT),
    key(up, REST_BAT),
    [up + 0.45, ...HALFWAY],
    [up + 0.95, ...HANGING],
    [down, ...HANGING],
    [down + 0.5, ...HALFWAY],
    key(down + 1, REST_BAT),
  ]);
  return (t) => sampleTrack(track, t);
};

/** Waiting: a recording of someone standing about, with a bat on the shoulder or let down. */
export const batRest: ClipBuilder = ({ style }) => {
  const nth = Math.round(style * 16);
  const take = recordedTake("stand", nth);
  const { duration } = take;
  const lets = nth % 3 === 0;
  const up = 1.6 + (nth % 4) * 0.2;
  const down = duration - 1.7;
  const lowered = hand("l", [0.14, -0.46, 0.12], { elbow: [0.5, -0.2, -1], turn: 15 });
  const path = lets ? batPath(up, down) : () => REST_BAT;
  return {
    ...take,
    loop: true,
    markers: {},
    armL: lets
      ? [
          [0, BAT_REST.armL],
          [up, BAT_REST.armL],
          [up + 0.9, lowered],
          [down, lowered],
          [down + 1, BAT_REST.armL],
        ]
      : stillArm(BAT_REST.armL),
    gripL: [[0, 1]],
    gripR: [[0, 0.55]],
    bat: take.pelvis.map(([t, ...pelvis], i) => {
      const trunk = { pelvis, hips: take.hips[i].slice(1), chest: take.chest[i].slice(1) };
      return [t, ...batWithChest(path(t), BAT_REST, trunk)];
    }),
    onBat: [[0, 1, 0]],
  };
};

/** What a hitter's eyes do once the pitch is in the mitt: the umpire, then the pitcher. */
const UMPIRE: Row = [-2.2, 1.6, 1.1];
const PLATE: Row = [1.6, 1.2, 2.6];

/** Lets the stance go for a moment without leaving the box, then digs back in. */
export const batRelax: ClipBuilder = ({ style }) => {
  const from = inStance(style);
  const [x, y, z] = from.pelvis;
  const bat = from.bat as Row;
  const slow = 1 + style * 0.15;
  const laid = [-0.1, 1.2, 0.33, -0.32, 0.74, -0.6];
  const footR = from.footR;
  return gesture({
    from,
    duration: 2.7 * slow,
    settle: 0.1,
    pelvis: [
      [0.5 * slow, x - 0.02, 0.92, z + 0.1],
      [1.35 * slow, x - 0.03, 0.915, z + 0.1],
      [1.9 * slow, x + 0.03, y + 0.03, z],
      [2.2 * slow, x - 0.03, y + 0.01, z],
    ],
    hips: [
      [0.55 * slow, from.hips[0] + 2, 9, 2],
      [1.35 * slow, from.hips[0], 9, 2],
    ],
    chest: [
      [0.6 * slow, -10, 9, 5],
      [1.35 * slow, -4, 9, 4],
    ],
    look: [
      [0.1, ...PITCHER],
      [0.3 * slow, ...PLATE],
      [0.62 * slow, ...UMPIRE],
      [1.1 * slow, ...UMPIRE],
      [1.45 * slow, ...PLATE],
      [1.8 * slow, ...PITCHER],
    ],
    // The back foot twists into its hole again.
    footR: [
      [1.4 * slow, ...footR],
      [1.52 * slow, footR[0], 0, footR[2], footR[3], 22],
      [1.64 * slow, footR[0], 0, footR[2], footR[3] - 10, 24],
      [1.78 * slow, footR[0], 0, footR[2], footR[3], 22],
      [1.94 * slow, ...footR],
    ],
    bat: [
      [0.12, ...bat],
      [0.6 * slow, ...laid],
      [1.35 * slow, ...laid],
      // A slow half swing at the pitcher on the way back up.
      [1.7 * slow, -0.02, 1.08, 0.42, 0.55, 0.5, 0.55],
      [2.05 * slow, -0.16, 1.18, 0.38, -0.05, 0.98, 0.1],
    ],
  });
};

/** Strolls out of the box after a swing, bat in hand. */
export const batLeave: ClipBuilder = () => {
  const [left, right] = [BAT_REST.footL, BAT_REST.footR];
  return gesture({
    from: BAT_REST,
    move: [0, -OUT],
    duration: 1.7,
    pelvis: [
      [0.4, 0.04, 0.95, -0.1],
      [0.75, -0.05, 0.95, -0.36],
      [1.05, 0.03, 0.955, -0.62],
    ],
    look: [
      [0.4, ...UMPIRE],
      [1.0, 4, 0.8, 5],
    ],
    footR: [
      [0.12, ...right],
      [0.34, -0.2, 0.07, -0.14, -18, 14],
      at(0.56, right, 0, -0.4),
      at(1.0, right, 0, -0.4),
      [1.18, -0.18, 0.05, -0.54, -18, 10],
      at(1.36, right, 0, -OUT),
    ],
    footL: [[0.56, ...left], [0.8, 0.22, 0.08, -0.2, 26, 14], at(1.0, left, 0, -OUT)],
  });
};

/** Backs out of the box, away from the plate. */
export const batStepOut: ClipBuilder = ({ style }) => {
  const from = inStance(style);
  return gesture({
    from,
    to: BAT_REST,
    move: [0, -OUT],
    duration: 1.9,
    pelvis: [
      [0.5, -0.02, 0.93, -0.27],
      [1.2, 0, 0.98, -0.6],
    ],
    look: [
      [0.05, ...PITCHER],
      [0.3, ...PLATE],
      [0.65, ...UMPIRE],
      [1.05, ...UMPIRE],
      [1.45, 2, 0.9, 6],
    ],
    footR: [
      [0.1, ...from.footR],
      [0.32, -0.28, 0.07, -0.22, -8, 12],
      [0.54, -0.2, 0, -0.5, -12, 0],
      [1.08, -0.2, 0, -0.5, -12, 0],
      [1.26, -0.17, 0.05, -0.6, -14, 10],
      at(1.44, BAT_REST.footR, 0, -OUT),
    ],
    footL: [
      [0.54, ...from.footL],
      [0.8, 0.26, 0.07, -0.35, 12, 14],
      at(1.06, BAT_REST.footL, 0, -OUT),
    ],
    bat: [
      [0.4, -0.1, 1.2, 0.34, -0.15, 0.95, 0.1],
      [0.9, 0.12, 1.18, 0.02, 0.1, 0.95, 0.15],
    ],
    onBat: [
      [0.5, 1, 1],
      [0.8, 1, 0],
    ],
  });
};

/** Steps in, digs the back foot, taps the plate and brings the bat up. */
export const batStepIn: ClipBuilder = ({ style }) => {
  const to = inStance(style);
  const tap = (y: number): number[] => [0.02, 0.78 + y, OUT + 0.34, 0.12, -0.72 + y, 0.68];
  const footR = at(0, to.footR, 0, OUT).slice(1);
  return gesture({
    from: BAT_REST,
    to,
    move: [0, OUT],
    duration: 3.6,
    settle: 0.25,
    markers: { touch: 2.05 },
    pelvis: [
      [0.3, -0.03, 0.97, 0.16],
      [0.6, -0.05, 0.92, 0.42],
      [1.1, -0.04, 0.91, 0.62],
      [2.05, 0, 0.88, 0.72],
      [2.5, -0.02, 0.89, 0.7],
    ],
    hips: [
      [1.2, 0, 14, 0],
      [2.05, 4, 24, 0],
      [2.5, 4, 22, 0],
    ],
    chest: [
      [2.05, 2, 20, 0],
      [2.5, 0, 16, 0],
    ],
    look: [
      [0.5, 0, 0.3, 2.2],
      [2.05, 0.1, 0.1, 1.9],
      [2.6, 8, 1.4, 1.8],
    ],
    footR: [
      [0.12, ...BAT_REST.footR],
      [0.34, -0.26, 0.07, 0.44, -8, 12],
      [0.56, ...footR],
      // Twisting the back foot into the dirt.
      [1.05, ...footR],
      [1.18, footR[0], 0, footR[2], footR[3], 22],
      [1.32, footR[0], 0, footR[2], footR[3] - 12, 24],
      [1.48, footR[0], 0, footR[2], footR[3], 22],
      [1.64, ...footR],
    ],
    footL: [[0.56, ...BAT_REST.footL], [0.82, 0.26, 0.07, 0.5, 14, 14], at(1.08, to.footL, 0, OUT)],
    bat: [
      [0.45, 0.17, 1.18, 0.62, 0.05, 0.9, 0.4],
      [0.95, 0.16, 0.98, 0.98, 0.05, 0.1, 0.98],
      [1.7, 0.05, 0.86, 1.06, 0.1, -0.5, 0.85],
      [2.05, ...tap(0)],
      [2.2, ...tap(0.07)],
      [2.36, ...tap(0)],
      [2.7, 0.0, 1.05, 1.16, 0.1, 0.35, 0.9],
      [3.05, -0.18, 1.26, OUT + 0.4, -0.2, 0.95, 0.1],
    ],
    onBat: [
      [1.0, 1, 0],
      [1.6, 1, 1],
    ],
    gripR: [
      [1.2, 0.4],
      [1.6, 1],
      [3.3, 1],
    ],
    armL: [[1.8, batArmL]],
    armR: [
      [1.7, hand("r", [0.02, -0.3, 0.34], { elbow: [0.6, -0.8, -0.2] })],
      [2.8, batArmR],
    ],
  });
};

/** Bat upright in the bottom hand while the other tightens the strap at that wrist. */
export const batGloves: ClipBuilder = () => {
  const up = [0.06, 1.14, 0.36, 0.1, 0.98, 0.12];
  const strap = (k: number) =>
    pin("r", [-0.1 - k * 0.09, 1.21 + k * 0.03, 0.34 + k * 0.02], {
      elbow: [0.8, -0.6, -0.1],
      turn: 40,
      flex: 15,
    });
  return gesture({
    from: BAT_REST,
    duration: 4,
    chest: [
      [0.7, 0, 8, 0],
      [2.9, 0, 8, 0],
    ],
    look: [
      [0.6, 0.1, 0.8, 1.1],
      [2.7, 0.1, 0.8, 1.1],
      [3.2, 4, 1.5, 12],
    ],
    armL: [
      [0.7, hand("l", [-0.12, -0.26, 0.28], { elbow: [0.9, -0.5, -0.1] })],
      [2.9, hand("l", [-0.12, -0.26, 0.28], { elbow: [0.9, -0.5, -0.1] })],
    ],
    armR: [
      [0.85, strap(0)],
      [1.1, strap(1)],
      [1.4, strap(0)],
      [1.65, strap(1)],
      [2.1, strap(0)],
      [2.35, strap(1)],
      [2.7, strap(0)],
    ],
    gripR: [
      [0.8, 0.7],
      [2.6, 0.7],
    ],
    bat: [
      [0.75, ...up],
      [2.85, ...up],
    ],
  });
};

/** Two easy half-swings, the barrel floating through the zone and back. */
export const batLoosen: ClipBuilder = ({ style }) => {
  const back = [-0.12, 1.08, 0.3, -0.72, 0.6, -0.1];
  const through = [0.16, 0.96, 0.38, 0.72, 0.05, 0.68];
  const pace = 0.95 + style * 0.25;
  const swing = (t: number): number[][] => [
    [t, ...back],
    [t + 0.28 * pace, 0.02, 0.98, 0.42, -0.3, 0.1, 0.94],
    [t + 0.5 * pace, ...through],
    [t + 0.8 * pace, 0.04, 1.0, 0.42, 0.1, 0.3, 0.94],
  ];
  const second = 0.8 + 1.15 * pace;
  const done = second + 0.8 * pace;
  return gesture({
    from: BAT_REST,
    duration: done + 1.1,
    pelvis: [
      [0.8, -0.04, 0.96, -0.02],
      [0.8 + 0.5 * pace, 0.04, 0.96, 0],
      [second, -0.04, 0.96, -0.02],
      [second + 0.5 * pace, 0.04, 0.96, 0],
    ],
    hips: [
      [0.8, -14, 6, 0],
      [0.8 + 0.5 * pace, 24, 5, 0],
      [second, -14, 6, 0],
      [second + 0.5 * pace, 24, 5, 0],
    ],
    chest: [
      [0.8, -18, 6, 0],
      [0.8 + 0.5 * pace, 14, 4, 0],
      [second, -18, 6, 0],
      [second + 0.5 * pace, 14, 4, 0],
    ],
    look: [
      [0.8, 10, 1.4, 5],
      [done, 10, 1.4, 5],
    ],
    armL: [
      [0.7, hand("l", [-0.15, -0.3, 0.34], { elbow: [0.6, -0.8, 0] })],
      [done, hand("l", [-0.15, -0.3, 0.34], { elbow: [0.6, -0.8, 0] })],
    ],
    armR: [
      [0.7, hand("r", [0.02, -0.28, 0.32], { elbow: [0.6, -0.8, -0.2] })],
      [done, hand("r", [0.02, -0.28, 0.32], { elbow: [0.6, -0.8, -0.2] })],
    ],
    bat: [...swing(0.8), ...swing(second)],
    onBat: [
      [0.25, 1, 0],
      [0.65, 1, 1],
      [done, 1, 1],
      [done + 0.45, 1, 0],
    ],
    gripR: [
      [0.6, 1],
      [done, 1],
    ],
  });
};

/** Hands wide on the bat: overhead, then trunk turns with it level at the chest. */
export const batTwist: ClipBuilder = () => {
  const wide = 0.5;
  const level = (x: number, z: number, dx: number, dz: number): number[] => [
    x,
    1.24,
    z,
    dx,
    0,
    dz,
    wide,
  ];
  return gesture({
    from: BAT_REST,
    duration: 5,
    hips: [
      [2.1, 14, 2, 0],
      [2.9, -14, 2, 0],
      [3.6, 10, 2, 0],
    ],
    chest: [
      [1.2, 0, -6, 0],
      [2.1, 30, 2, 0],
      [2.9, -30, 2, 0],
      [3.6, 24, 2, 0],
    ],
    look: [
      [1.2, 0, 2.4, 10],
      [2.1, 7, 1.5, 9],
      [2.9, -7, 1.5, 9],
    ],
    armL: [
      [0.7, hand("l", [0.05, -0.2, 0.38], { elbow: [0.8, -0.6, 0] })],
      [1.2, hand("l", [0.06, 0.4, 0.2], { elbow: [0.9, -0.1, 0.2] })],
      [3.8, hand("l", [0.05, -0.2, 0.38], { elbow: [0.8, -0.6, 0] })],
    ],
    armR: [
      [0.7, hand("r", [0.05, -0.2, 0.38], { elbow: [0.8, -0.6, 0] })],
      [1.2, hand("r", [0.06, 0.4, 0.2], { elbow: [0.9, -0.1, 0.2] })],
      [3.8, hand("r", [0.05, -0.2, 0.38], { elbow: [0.8, -0.6, 0] })],
    ],
    bat: [
      [0.7, ...level(0.25, 0.42, -1, 0)],
      [1.15, 0.25, 1.86, 0.2, -1, 0, 0, wide],
      [1.4, 0.25, 1.86, 0.18, -1, 0, 0, wide],
      [1.75, ...level(0.27, 0.42, -1, 0)],
      [2.1, ...level(0.46, 0.13, -0.72, 0.69)],
      [2.9, ...level(-0.1, 0.5, -0.72, -0.69)],
      [3.6, ...level(0.42, 0.18, -0.82, 0.57)],
      [4.0, ...level(0.28, 0.4, -1, 0.1)],
    ],
    onBat: [
      [0.3, 1, 0],
      [0.7, 1, 1],
      [4.0, 1, 1],
      [4.4, 1, 0],
    ],
    gripR: [
      [0.7, 1],
      [4, 1],
    ],
  });
};
