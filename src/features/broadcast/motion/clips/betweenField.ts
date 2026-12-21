import { hand, joints } from "../arms";
import { pin } from "../clip";
import { GATHERED } from "./betweenPitcher";
import { gesture, LEADING, READIED, repeat, SLOTTED, STANDING } from "./neutral";
import type { ClipBuilder } from "./shared";
import { at, gatherL, READY, STAND } from "./shared";

/** Drags a spike across the dirt to level a bad hop, three strokes. */
export const fieldSmooth: ClipBuilder = () =>
  gesture({
    from: STANDING,
    duration: 4,
    pelvis: [
      [0.4, 0.08, 0.95, 0.02],
      [3.3, 0.08, 0.95, 0.02],
    ],
    hips: [
      [0.5, 4, 5, 2],
      [3.2, 4, 5, 2],
    ],
    chest: [
      [0.5, -6, 14, -2],
      [3.1, -6, 14, -2],
    ],
    look: [
      [0.5, -0.2, 0, 1.3],
      [3.2, -0.2, 0, 1.3],
    ],
    footL: [[3.4, ...STAND.footL]],
    footR: [
      [0.35, ...STAND.footR],
      ...repeat(3, (i) => [
        [0.6 + i * 0.85, -0.2, 0.05, 0.36, -24, 0],
        [0.75 + i * 0.85, -0.2, 0.0, 0.46, -28, 0],
        [1.25 + i * 0.85, -0.22, 0.0, 0.08, -34, 4],
      ]),
      [3.15, -0.18, 0.04, 0.08, -20, 8],
      [3.35, ...STAND.footR],
    ],
  });

/** Two short steps in as the pitch is thrown, landing balanced (`plant`). */
export const fieldCreep: ClipBuilder = () =>
  gesture({
    from: STANDING,
    to: READIED,
    move: [0, 0.75],
    duration: 1.7,
    markers: { plant: 1.3 },
    pelvis: [
      [0.3, 0.05, 0.96, 0.06],
      [0.8, -0.04, 0.9, 0.38],
      [1.3, 0, 0.83, 0.6],
    ],
    hips: [
      [0.6, 0, 12, 0],
      [1.3, 0, 28, 0],
    ],
    footL: [
      [0.62, ...STAND.footL],
      [0.72, 0.16, 0, 0.19, 20, 30],
      [0.95, 0.26, 0.08, 0.55, 14, 16],
      [1.25, 0.36, 0, 0.87, 16, 4],
    ],
    footR: [
      [0.12, ...STAND.footR],
      [0.22, -0.15, 0, 0.08, -14, 28],
      [0.42, -0.18, 0.08, 0.3, -12, 14],
      [0.62, -0.2, 0, 0.5, -12, 0],
      [0.96, -0.2, 0, 0.5, -12, 10],
      [1.12, -0.28, 0.05, 0.7, -14, 14],
      [1.3, ...at(0, READY.footR, 0, 0.75).slice(1)],
    ],
    armL: [[0.6, hand("l", [0.1, -0.4, 0.2], { turn: 0 })]],
    armR: [[0.6, hand("r", [0.1, -0.4, 0.2], { turn: 0 })]],
  });

/** Fist into the pocket of the glove. */
export const fieldPunch: ClipBuilder = ({ style }) => {
  const hits = 2 + Math.round(style * 2);
  const beat = 0.44;
  const away = hand("r", [0.08, -0.22, 0.24], { elbow: [0.8, -0.6, -0.3], turn: 10, flex: 0 });
  const into = hand("r", [-0.1, -0.2, 0.29], { elbow: [0.8, -0.6, -0.2], turn: 10, flex: 0 });
  const end = 0.55 + hits * beat;
  return gesture({
    from: STANDING,
    duration: end + 0.9,
    chest: [
      [0.5, 0, 6, 0],
      [end, 0, 6, 0],
    ],
    look: [
      [0.5, -2, 1, 12],
      [end, 3, 1.2, 14],
    ],
    armL: [
      [0.5, gatherL],
      [end, gatherL],
    ],
    armR: repeat(hits, (i) => [
      [0.5 + i * beat, away],
      [0.66 + i * beat, into],
    ]),
    gripR: [
      [0.4, 1],
      [end, 1],
    ],
  });
};

/** Arm up to teammates: how many are out. */
export const fieldOuts: ClipBuilder = ({ style }) => {
  const s = style > 0.5 ? 1 : -1;
  const up = (forward: number) =>
    joints("r", { raise: 128, forward, external: 92, bend: 42, turn: 10 });
  return gesture({
    from: STANDING,
    duration: 3,
    hips: [
      [0.7, s * 14, 2, 0],
      [2.1, s * 14, 2, 0],
    ],
    chest: [
      [0.7, s * 16, 0, 2],
      [2.1, s * 14, 0, 2],
    ],
    look: [
      [0.6, s * 12, 1.6, 10],
      [1.5, s * 12, 1.6, 10],
      [2.1, -s * 6, 1.6, 12],
    ],
    armR: [
      [0.35, hand("r", [0.2, -0.2, 0.28], { elbow: [0.6, -0.8, -0.2], turn: 0 })],
      [0.8, up(24)],
      [1.0, up(40)],
      [1.2, up(20)],
      [1.4, up(40)],
      [1.65, up(26)],
      [2.05, hand("r", [0.2, -0.2, 0.28], { elbow: [0.6, -0.8, -0.2], turn: 0 })],
    ],
    gripR: [
      [0.6, 0.55],
      [1.9, 0.55],
    ],
  });
};

/** An easy catch in front of the chest; ends gathered, ready for a warm-up throw. */
export const fieldCatchChest: ClipBuilder = () => {
  const c = 0.6;
  return gesture({
    from: STANDING,
    to: GATHERED,
    duration: 1.4,
    markers: { catch: c },
    reach: { marker: "catch", with: "glove", before: 0.35, after: 0.45 },
    pelvis: [
      [c, 0, 0.96, 0.02],
      [c + 0.12, 0, 0.965, 0],
    ],
    look: [
      [0.1, 0, 1.6, 12],
      [c, 0.05, 1.3, 1.6],
      [c + 0.3, 0, 1.0, 1.4],
      [1.2, 0, 1.4, 15],
    ],
    armL: [
      [0.3, hand("l", [-0.02, -0.18, 0.36], { elbow: [0.6, -0.8, -0.1], turn: 10, flex: -20 })],
      [c, hand("l", [-0.08, -0.1, 0.42], { elbow: [0.6, -0.8, -0.1], turn: 5, flex: -35 })],
      [c + 0.1, hand("l", [-0.08, -0.14, 0.35], { elbow: [0.6, -0.8, -0.1], turn: 5, flex: -15 })],
    ],
    armR: [
      [0.35, hand("r", [0.02, -0.2, 0.32], { elbow: [0.6, -0.8, -0.1], turn: 0 })],
      [c, hand("r", [-0.02, -0.14, 0.36], { elbow: [0.6, -0.8, -0.1], turn: 0, flex: -15 })],
    ],
  });
};

/** Tug at the bill of the cap. */
export const idleCap: ClipBuilder = ({ style }) => {
  const bill = pin("r", [-0.12, 1.665, 0.23], { elbow: [0.8, -0.6, 0.2], turn: 20, flex: 15 });
  const tug = pin("r", [-0.12, 1.64, 0.245], { elbow: [0.8, -0.6, 0.2], turn: 20, flex: 20 });
  return gesture({
    from: STANDING,
    duration: 2.4,
    chest: [
      [0.6, 0, 6, 0],
      [1.4, 0, 5, 0],
    ],
    look: [
      [0.6, 0, 0.7, 6],
      [1.3, 0, 0.8, 7],
      [1.8, (style - 0.5) * 10, 1.4, 14],
    ],
    armR: [
      [0.35, hand("r", [0.08, -0.14, 0.32], { elbow: [0.7, -0.7, -0.1], turn: 10 })],
      [0.68, bill],
      [0.9, tug],
      [1.08, bill],
      [1.25, tug],
      [1.6, hand("r", [0.12, -0.28, 0.28], { elbow: [0.6, -0.7, -0.3], turn: 15 })],
    ],
    gripR: [
      [0.6, 0.6],
      [1.3, 0.6],
    ],
  });
};

/** Hands on the hips, weight from one leg to the other, a look around. */
export const idleHips: ClipBuilder = ({ style }) => {
  const s = style > 0.5 ? 1 : -1;
  const hipL = pin("l", [0.26, 1.04, 0.02], { elbow: [0.9, 0, -0.5], turn: 60, flex: 30 });
  const hipR = pin("r", [-0.26, 1.04, 0.02], { elbow: [0.9, 0, -0.5], turn: 60, flex: 30 });
  return gesture({
    from: STANDING,
    duration: 5.2,
    pelvis: [
      [0.8, 0.05 * s, 0.985, 0],
      [2.2, 0.05 * s, 0.985, 0],
      [3, -0.05 * s, 0.985, 0],
      [4.2, -0.05 * s, 0.985, 0],
    ],
    hips: [
      [0.8, 0, 1, 3 * s],
      [2.2, 0, 1, 3 * s],
      [3, 0, 1, -3 * s],
      [4.2, 0, 1, -3 * s],
    ],
    chest: [
      [0.8, 0, 2, -3 * s],
      [2.2, 0, 2, -3 * s],
      [3, 0, 2, 3 * s],
      [4.2, 0, 2, 3 * s],
    ],
    look: [
      [1, s * 8, 1.5, 13],
      [2.2, s * 8, 1.5, 13],
      [3, -s * 6, 1.2, 13],
      [4.1, -s * 6, 1.2, 13],
    ],
    armL: [
      [0.7, hipL],
      [4.3, hipL],
    ],
    armR: [
      [0.8, hipR],
      [4.4, hipR],
    ],
  });
};

/** Loosens the back: elbows up, trunk turning side to side. */
export const idleStretch: ClipBuilder = () => {
  const up = { raise: 72, forward: 52, external: 12, bend: 112, turn: 50 };
  return gesture({
    from: STANDING,
    duration: 4,
    hips: [
      [1.1, 12, 2, 0],
      [1.9, -12, 2, 0],
      [2.7, 10, 2, 0],
    ],
    chest: [
      [0.5, 0, 2, 0],
      [1.1, 34, 2, 0],
      [1.9, -34, 2, 0],
      [2.7, 30, 2, 0],
      [3.4, 0, 2, 0],
    ],
    look: [
      [1.1, 6, 1.5, 9],
      [1.9, -6, 1.5, 9],
      [2.7, 5, 1.5, 9],
    ],
    armL: [
      [0.7, joints("l", up)],
      [3, joints("l", up)],
    ],
    armR: [
      [0.7, joints("r", up)],
      [3, joints("r", up)],
    ],
  });
};

/** Checks both sides, shuffling a foot to get comfortable. */
export const idleLook: ClipBuilder = ({ style }) => {
  const s = style > 0.5 ? 1 : -1;
  return gesture({
    from: STANDING,
    duration: 4.4,
    pelvis: [
      [1.3, 0.05, 0.98, 0],
      [2.3, 0.05, 0.98, 0],
      [3, -0.03, 0.98, 0],
    ],
    hips: [
      [1, s * 8, 3, 2],
      [2.8, -s * 8, 3, -2],
    ],
    chest: [
      [0.9, s * 14, 4, 0],
      [1.7, s * 14, 4, 0],
      [2.7, -s * 14, 3, 0],
      [3.4, -s * 12, 3, 0],
    ],
    look: [
      [0.7, s * 14, 1.5, 9],
      [1.7, s * 14, 1.5, 9],
      [2.5, -s * 12, 1.4, 10],
      [3.4, -s * 12, 1.4, 10],
    ],
    footR: [
      [1.5, ...STAND.footR],
      [1.68, -0.18, 0.04, 0.05, -16, 12],
      [1.86, -0.21, 0, 0.03, -18, 0],
      [3.3, -0.21, 0, 0.03, -18, 0],
      [3.48, -0.18, 0.04, 0.05, -16, 12],
      [3.66, ...STAND.footR],
    ],
  });
};

export const umpireRise: ClipBuilder = () =>
  gesture({
    from: SLOTTED,
    to: STANDING,
    duration: 1.3,
    footL: [
      [0.35, ...SLOTTED.footL],
      [0.5, 0.22, 0.04, 0.16, 13, 8],
      [0.66, ...STAND.footL],
    ],
    footR: [
      [0.7, ...SLOTTED.footR],
      [0.86, -0.23, 0.04, 0.04, -16, 10],
      [1.02, ...STAND.footR],
    ],
  });
export const umpireCrouch: ClipBuilder = () =>
  gesture({
    from: STANDING,
    to: SLOTTED,
    duration: 1.4,
    footL: [
      [0.1, ...STAND.footL],
      [0.26, 0.22, 0.04, 0.16, 13, 8],
      [0.42, ...SLOTTED.footL],
    ],
    footR: [
      [0.45, ...STAND.footR],
      [0.6, -0.23, 0.04, 0.04, -16, 10],
      [0.76, ...SLOTTED.footR],
    ],
  });

/** Brush out of the pocket, bends over the plate half a metre in front, sweeps it clean. */
export const umpireDust: ClipBuilder = () => {
  const strokes = 5;
  const beat = 0.3;
  const from = 1.35;
  const until = from + strokes * beat;
  const bent = [0, 0.66, -0.26];
  const sweep = (x: number) =>
    pin("r", [x, 0.2, 0.5], { elbow: [0.8, -0.2, -0.5], turn: 60, flex: 10 });
  const brace = pin("l", [0.2, 0.62, 0.24], { elbow: [0.9, 0, -0.3], turn: 60, flex: 15 });
  return gesture({
    from: STANDING,
    duration: until + 1.6,
    markers: { touch: from },
    pelvis: [
      [0.5, 0, 0.98, -0.02],
      [from, ...bent],
      [until, ...bent],
      [until + 0.9, 0, 0.97, -0.03],
    ],
    hips: [
      [0.5, 0, 4, 0],
      [from, 0, 62, 0],
      [until, 0, 62, 0],
      [until + 0.9, 0, 6, 0],
    ],
    chest: [
      [from, 0, 22, 0],
      [until, 0, 22, 0],
      [until + 0.8, 0, 6, 0],
    ],
    look: [
      [0.5, 0, 0.6, 3],
      [from, 0, 0, 0.7],
      [until, 0, 0, 0.7],
      [until + 0.8, 0, 1.2, 9],
    ],
    armL: [
      [from - 0.05, brace],
      [until, brace],
    ],
    armR: [
      [0.4, hand("r", [0.06, -0.4, -0.12], { elbow: [0.6, -0.1, -0.9], turn: 40 })],
      [0.8, hand("r", [0.12, -0.36, 0.2], { turn: 30 })],
      ...repeat(strokes, (i) => [
        [from + i * beat, sweep(i % 2 ? 0.02 : -0.24)] as [number, ReturnType<typeof sweep>],
      ]),
      [until + 0.6, hand("r", [0.12, -0.38, 0.18], { turn: 30 })],
      [until + 1.0, hand("r", [0.06, -0.4, -0.12], { elbow: [0.6, -0.1, -0.9], turn: 40 })],
    ],
    gripR: [
      [0.4, 0.9],
      [until + 1, 0.9],
    ],
  });
};

/** Glance at the ball-strike indicator in the left hand. */
export const umpireCount: ClipBuilder = () => {
  const see = pin("l", [0.08, 1.2, 0.32], { elbow: [0.6, -0.8, -0.1], turn: -50, flex: 15 });
  return gesture({
    from: STANDING,
    duration: 2.6,
    chest: [
      [0.6, 0, 6, 0],
      [1.6, 0, 6, 0],
    ],
    look: [
      [0.6, 0.1, 0.8, 0.8],
      [1.5, 0.1, 0.8, 0.8],
      [2, 0, 1.4, 14],
    ],
    armL: [
      [0.6, see],
      [1.55, see],
    ],
    gripL: [
      [0.6, 0.7],
      [1, 0.9],
      [1.2, 0.7],
      [1.6, 0.7],
    ],
  });
};

export const runnerSettle: ClipBuilder = () =>
  gesture({
    from: STANDING,
    to: LEADING,
    duration: 1.2,
    footL: [
      [0.1, ...STAND.footL],
      [0.28, 0.3, 0.05, 0.11, 11, 10],
      [0.46, ...LEADING.footL],
    ],
    footR: [
      [0.46, ...STAND.footR],
      [0.64, -0.3, 0.05, 0.07, -20, 10],
      [0.82, ...LEADING.footR],
    ],
  });

/** Side shuffle toward the next base (-x) or back; the feet never cross. */
const shuffle = (dx: number): ReturnType<ClipBuilder> => {
  const lead = dx < 0 ? "footR" : "footL";
  const trail = dx < 0 ? "footL" : "footR";
  const steps = (row: readonly number[], t: number) => [
    [t, ...row],
    [t + 0.15, row[0] + dx * 0.55, 0.05, ...row.slice(2)],
    at(t + 0.3, row, dx),
  ];
  return gesture({
    from: LEADING,
    move: [dx, 0],
    duration: 1.1,
    pelvis: [[0.4, dx * 0.5, 0.775, -0.12]],
    look: [
      [0.3, 1, 1.4, 15],
      [0.7, 2, 1.4, 15],
    ],
    [lead]: steps(LEADING[lead], 0.08),
    [trail]: steps(LEADING[trail], 0.42),
  });
};
export const runnerExtend: ClipBuilder = () => shuffle(-0.5);
export const runnerRetreat: ClipBuilder = () => shuffle(0.5);
