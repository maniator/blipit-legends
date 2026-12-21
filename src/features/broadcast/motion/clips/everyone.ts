import { hand, joints } from "../arms";
import type { ArmKey } from "../clip";
import { pin, styled } from "../clip";
import type { ClipBuilder } from "./shared";
import { at, idleWaves, key, STAND, standArmL, standArmR, still, stillArm } from "./shared";
import { throwArms, throwBody } from "./throwing";

/** How someone waits once they have settled. Style picks one, so neighbours differ. */
const HABITS: readonly { armL: ArmKey[1]; armR: ArmKey[1] }[] = (() => {
  const onHip = (side: "l" | "r", x: number) =>
    pin(side, [x, 1.03, 0.0], { elbow: [0.9, 0.1, -0.6], turn: 60, flex: 35 });
  const thumbInBelt = pin("r", [-0.2, 0.96, 0.12], {
    elbow: [0.7, -0.3, -0.9],
    turn: 50,
    flex: 25,
  });
  const gloveUnder = hand("l", [-0.16, -0.34, 0.2], {
    elbow: [0.7, -0.7, -0.3],
    turn: 30,
    flex: 15,
  });
  const overGlove = hand("r", [-0.12, -0.33, 0.24], {
    elbow: [0.7, -0.7, -0.3],
    turn: 40,
    flex: 20,
  });
  return [
    { armL: standArmL, armR: standArmR },
    { armL: onHip("l", 0.22), armR: standArmR },
    { armL: gloveUnder, armR: overGlove },
    { armL: standArmL, armR: thumbInBelt },
    { armL: onHip("l", 0.22), armR: onHip("r", -0.22) },
  ];
})();

/**
 * Waiting around: weight on one leg, then the other, hands settling wherever this person likes
 * them, a look at the surroundings. Length and timing follow style, so no two loops line up.
 */
export const stand: ClipBuilder = ({ style }) => {
  const nth = Math.round(style * 16);
  const habit = HABITS[nth % HABITS.length];
  const duration = 11 + ((nth * 7) % 16) * 0.35;
  const settle = 2.2 + (nth % 3) * 0.4;
  const shift = duration * styled(((nth * 5) % 16) / 15, 0.38, 0.5);
  const back = duration - 2.6;
  const glance = nth % 2 ? 1 : -1;
  const left = [0.06, 0.982, 0.01];
  return {
    duration,
    loop: true,
    markers: {},
    pelvis: [
      key(0, STAND.pelvis),
      key(shift, STAND.pelvis),
      key(shift + 0.9, left),
      key(back, left),
      key(back + 1, STAND.pelvis),
    ],
    hips: [
      key(0, STAND.hips),
      key(shift, STAND.hips),
      [shift + 0.9, -3, 1, 4],
      [back, -3, 1, 4],
      key(back + 1, STAND.hips),
    ],
    chest: [
      key(0, STAND.chest),
      key(shift - 0.1, STAND.chest),
      [shift + 1.1, 4, 4, -5],
      [back, 4, 6, -5],
      key(back + 1.2, STAND.chest),
    ],
    look: [
      key(0, STAND.look),
      [shift * 0.55, 0, 1.4, 15],
      [shift * 0.55 + 0.7, glance * 8, 1.1, 12],
      [shift + 0.4, glance * 7, 1.2, 12],
      [shift + 1.3, -glance * 3, 0.9, 9],
      [back - 0.8, -glance * 3, 0.9, 9],
      key(back + 0.2, STAND.look),
    ],
    armL: [
      [0, standArmL],
      [settle, standArmL],
      [settle + 0.9, habit.armL],
      [back - 0.3, habit.armL],
      [back + 0.8, standArmL],
    ],
    armR: [
      [0, standArmR],
      [settle + 0.2, standArmR],
      [settle + 1.15, habit.armR],
      [back - 0.1, habit.armR],
      [back + 1, standArmR],
    ],
    gripL: [[0, 0.55]],
    gripR: [[0, 0.55]],
    footL: still(STAND.footL),
    footR: still(STAND.footR),
    waves: [
      { on: "chest", at: 1, size: 1, cycles: 3, phase: style },
      { on: "pelvis", at: 1, size: 0.003, cycles: 3, phase: style + 0.2 },
      { on: "chest", at: 0, size: 1.2, cycles: 2, phase: style + 0.7 },
      { on: "pelvis", at: 0, size: 0.006, cycles: 2, phase: style + 0.4 },
    ],
  };
};

/** Two hops with the fists up; starts and ends on the ground. */
export const celebrate: ClipBuilder = ({ style }) => {
  const up = { raise: 150, forward: 30, external: 88, bend: 32 };
  const down = { raise: 95, forward: 44, external: 82, bend: 88 };
  const hop = (t: number, big: number) => [
    [t, 0, 0.86, -0.04],
    [t + 0.14, 0, 1.01 + big * 0.25, 0],
    [t + 0.29, 0, 1.0 + big, 0],
    [t + 0.44, 0, 1.0 + big * 0.4, 0],
    [t + 0.56, 0, 0.88, -0.04],
  ];
  const foot = (row: readonly number[], t: number, big: number) => [
    [t, ...row],
    [t + 0.13, row[0], 0, row[2], row[3], 56],
    [t + 0.2, row[0], big * 0.5, row[2] - 0.04, row[3], 60],
    [t + 0.29, row[0], big, row[2] - 0.12, row[3], 56],
    [t + 0.48, row[0], 0.02, row[2], row[3], 20],
    [t + 0.54, ...row],
  ];
  const fist = style > 0.5;
  return {
    duration: 2.4,
    loop: true,
    markers: {},
    pelvis: [key(0, STAND.pelvis), ...hop(0.25, 0.26), ...hop(1.0, 0.2), key(2.3, STAND.pelvis)],
    hips: [
      key(0, STAND.hips),
      [0.25, 0, 14, 0],
      [0.54, 6, -4, 0],
      [0.9, 0, 12, 0],
      [1.29, -6, -3, 0],
      [1.6, 0, 10, 0],
      key(2.3, STAND.hips),
    ],
    chest: [
      key(0, STAND.chest),
      [0.25, 0, 14, 0],
      [0.54, 4, -12, 0],
      [0.9, 0, 8, 0],
      [1.29, -4, -10, 0],
      [1.6, 0, 6, 0],
      key(2.3, STAND.chest),
    ],
    look: [
      [0, 0, 1.6, 10],
      [0.54, 0, 5, 10],
      [1.29, 0, 4, 10],
      [2.3, 0, 1.6, 10],
    ],
    armL: [
      [0, standArmL],
      [0.25, joints("l", { raise: 40, forward: 40, external: 40, bend: 110 })],
      [0.54, joints("l", fist ? down : up)],
      [0.86, joints("l", down)],
      [1.29, joints("l", up)],
      [1.7, joints("l", down)],
      [2.35, standArmL],
    ],
    armR: [
      [0, standArmR],
      [0.25, joints("r", { raise: 40, forward: 40, external: 40, bend: 110 })],
      [0.52, joints("r", up)],
      [0.88, joints("r", down)],
      [1.27, joints("r", up)],
      [1.74, joints("r", down)],
      [2.35, standArmR],
    ],
    footL: [[0, ...STAND.footL], ...foot(STAND.footL, 0.25, 0.2), ...foot(STAND.footL, 1.0, 0.15)],
    footR: [
      [0, ...STAND.footR],
      ...foot(STAND.footR, 0.27, 0.22),
      ...foot(STAND.footR, 1.02, 0.16),
    ],
    gripL: [
      [0, 0.4],
      [0.3, 1],
      [1.9, 1],
      [2.35, 0.4],
    ],
    gripR: [
      [0, 0.4],
      [0.3, 1],
      [1.9, 1],
      [2.35, 0.4],
    ],
  };
};

/** Head drops, hands go to the hips, a slow breath. */
export const dejected: ClipBuilder = () => ({
  duration: 3.2,
  loop: false,
  markers: {},
  pelvis: [key(0, STAND.pelvis), [0.9, 0.03, 0.985, -0.01], [3.2, 0.03, 0.982, -0.01]],
  hips: [key(0, STAND.hips), [0.9, 4, 3, 2], [3.2, 4, 3, 2]],
  chest: [
    key(0, STAND.chest),
    [0.5, 0, -4, 0],
    [1.2, -3, 16, -2],
    [2.2, -3, 14, -2],
    [3.2, -3, 17, -2],
  ],
  look: [
    [0, ...STAND.look],
    [0.5, 0, 2, 8],
    [1.1, 0.4, 0, 2.3],
    [2.4, -0.4, 0, 2.6],
    [3.2, 0, 0, 2.5],
  ],
  armL: [
    [0, standArmL],
    [0.8, pin("l", [0.27, 1.02, 0.02], { elbow: [0.9, 0, -0.5], turn: 60, flex: 30 })],
    [3.2, pin("l", [0.27, 1.01, 0.02], { elbow: [0.9, 0, -0.5], turn: 60, flex: 30 })],
  ],
  armR: [
    [0, standArmR],
    [0.9, pin("r", [-0.22, 1.02, 0.02], { elbow: [0.9, 0, -0.5], turn: 60, flex: 30 })],
    [3.2, pin("r", [-0.22, 1.01, 0.02], { elbow: [0.9, 0, -0.5], turn: 60, flex: 30 })],
  ],
  footL: still(STAND.footL),
  footR: still(STAND.footR),
});

/** Right hands meet at head height, half a metre in front. */
export const highFive: ClipBuilder = () => {
  const c = 0.42;
  return {
    duration: 0.95,
    loop: false,
    markers: { touch: c },
    reach: { marker: "touch", with: "throwing", before: 0.25, after: 0.15 },
    pelvis: [key(0, STAND.pelvis), [c, 0.0, 1.0, 0.06], [0.95, ...STAND.pelvis]],
    hips: [key(0, STAND.hips), [0.2, -8, 1, 0], [c, 10, 4, 0], key(0.95, STAND.hips)],
    chest: [key(0, STAND.chest), [0.2, -10, -4, 0], [c, 12, 4, 0], key(0.95, STAND.chest)],
    look: [
      [0, 0, 1.6, 4],
      [0.95, 0, 1.6, 4],
    ],
    armL: [
      [0, standArmL],
      [c, hand("l", [0.14, -0.44, 0.0], { elbow: [0.5, 0, -1], turn: 20 })],
      [0.9, standArmL],
    ],
    armR: [
      [0, standArmR],
      [0.24, joints("r", { raise: 88, forward: 24, external: 95, bend: 85, flex: -20 })],
      [c, joints("r", { raise: 104, forward: 52, external: 84, bend: 42, flex: -12 })],
      [c + 0.1, joints("r", { raise: 84, forward: 58, external: 60, bend: 48, flex: 10 })],
      [0.95, standArmR],
    ],
    footL: still(STAND.footL),
    footR: [
      [0, ...STAND.footR],
      [0.28, ...STAND.footR],
      [c, -0.15, 0, 0.08, -14, 24],
      [0.75, ...STAND.footR],
    ],
    gripR: [
      [0, 0.3],
      [0.24, 0],
      [0.55, 0],
      [0.9, 0.3],
    ],
  };
};

/** Dugout bench with its seat 0.45 m up; forearms on the thighs or leaning back, by style. */
export const sitBench: ClipBuilder = ({ style }) => {
  const forward = style < 0.6;
  const spread = 0.17 + style * 0.08;
  return {
    duration: 5,
    loop: true,
    markers: {},
    pelvis: still([0, 0.55, -0.32]),
    hips: still([(style - 0.5) * 10, forward ? 14 : -10, 0]),
    chest: still([0, forward ? 26 : 8, 0]),
    look: still([(style - 0.5) * 6, 1, 14]),
    armL: stillArm(
      pin("l", forward ? [0.09, 0.56, 0.24] : [0.2, 0.6, 0.02], {
        elbow: [0.9, -0.3, -0.3],
        turn: 40,
        flex: 10,
      }),
    ),
    armR: stillArm(
      pin("r", forward ? [-0.07, 0.56, 0.23] : [-0.2, 0.6, 0.04], {
        elbow: [0.9, -0.3, -0.3],
        turn: 40,
        flex: 10,
      }),
    ),
    footL: still([spread, 0, 0.3, 14, 0]),
    footR: still([-spread, 0, 0.24 - style * 0.12, -14, style * 24]),
    waves: idleWaves(0.7, style),
  };
};

/** Easy toss from a sideways start. */
export const warmupThrow: ClipBuilder = () => {
  const r = 1.0;
  const body = throwBody(0.2, r, 2);
  const glove = hand("l", [-0.14, -0.26, 0.28], { elbow: [0.7, -0.7, -0.1], turn: 15, flex: 20 });
  const ball = hand("r", [-0.1, -0.26, 0.26], { elbow: [0.7, -0.7, -0.1], turn: 15, flex: 25 });
  const arms = throwArms(0.2, r, 2, glove, ball);
  return {
    ...body,
    pelvis: [key(0, STAND.pelvis), ...body.pelvis],
    hips: [key(0, STAND.hips), ...body.hips],
    chest: [key(0, STAND.chest), ...body.chest],
    armL: [[0, glove], ...arms.armL],
    armR: [[0, ball], ...arms.armR],
    footL: [key(0, STAND.footL), [0.1, 0.18, 0.04, 0.24, -20, 8], ...body.footL],
    footR: [at(0, STAND.footR), [0.1, -0.26, 0.05, 0.07, -38, 14], ...body.footR],
  };
};
