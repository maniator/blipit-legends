import type { Keys } from "../tracks";
import habits from "./habits.json";
import { type PackedTake, type TakeKeys, takeKeys } from "./people";

/**
 * Small things real people do while they wait: a hand to the face, talking, laughing, sitting
 * about. Motion capture from the Microsoft Rocketbox library (MIT), baked by
 * `packages/scene3d/scripts/motion/recorded/habits.py`.
 */
export type HabitKind = keyof typeof habits.clips;

export const habitTakes = (kind: HabitKind): readonly PackedTake[] => habits.clips[kind];

/** The recorded chair is higher than a dugout bench, and its front edge is further forward. */
const BENCH = { down: -0.1, back: -0.32 };
/** Hands that rested on level thighs come up a little, because the thighs now slope. */
const HANDS_UP = 0.045;

const shifted = (keys: Keys, y: number, z: number): Keys =>
  keys.map(([t, ...row]) => [t, row[0], row[1] + y, row[2] + z, ...row.slice(3)]);

/** A take of someone standing. */
export const standingHabit = (kind: HabitKind, nth: number): TakeKeys => {
  const all = habitTakes(kind);
  return takeKeys(all[nth % all.length]);
};

/** A take of someone in a chair, moved onto the dugout bench. */
export const seatedHabit = (kind: HabitKind, nth: number): TakeKeys => {
  const all = habitTakes(kind);
  const take = takeKeys(all[nth % all.length], habits.seated);
  const raise = ([t, goal]: TakeKeys["armL"][number]): TakeKeys["armL"][number] => [
    t,
    { ...goal, at: [goal.at[0], goal.at[1] + HANDS_UP, goal.at[2]] },
  ];
  return {
    ...take,
    pelvis: shifted(take.pelvis, BENCH.down, BENCH.back),
    footL: shifted(take.footL, 0, BENCH.back),
    footR: shifted(take.footR, 0, BENCH.back),
    armL: take.armL.map(raise),
    armR: take.armR.map(raise),
  };
};
