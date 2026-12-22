import { type Cosmetic, cosmeticFor } from "@feat/broadcast/timeline/cosmetic";

import { getMotionInfo } from "./sample";
import type { MotionName } from "./types";

/** What people do with themselves while nothing is happening. */

export type IdleKind =
  | "pitcher"
  | "catcher"
  | "masked"
  | "batter"
  | "infielder"
  | "outfielder"
  | "umpire_plate"
  | "umpire_base"
  | "runner"
  | "on_deck"
  | "coach"
  | "dugout"
  | "bench"
  | "rail";

export interface IdleEntry {
  motion: MotionName;
  t0: number;
  t1: number;
  /** Always the start of the motion, so consecutive entries meet in the same pose. */
  offset: number;
  /** Play the motion with this style: its length depends on it, and it adds variety. */
  style: number;
}

interface Routine {
  /** The looping pose everything else leaves from and returns to. */
  rest: MotionName;
  /** Gestures and how often each comes up. */
  habits: readonly (readonly [MotionName, number])[];
  /** A longer sequence for a long wait. */
  break?: readonly MotionName[];
}

const ROUTINES: Record<IdleKind, Routine> = {
  pitcher: {
    rest: "stand",
    habits: [
      ["pitch_rub", 4],
      ["pitch_rosin", 2],
      ["habit_cap", 1.5],
      ["habit_face", 3],
      ["habit_spit", 1.5],
      ["idle_cap", 1],
      ["idle_look", 2],
      ["idle_fidget", 1],
    ],
  },
  catcher: {
    rest: "catcher_crouch",
    habits: [["catcher_signs", 1]],
    break: ["catcher_rise", "catcher_point", "catcher_squat"],
  },
  /** The catcher on his feet: nothing that needs a bare face. */
  masked: {
    rest: "stand",
    habits: [
      ["idle_look", 3],
      ["field_punch", 2],
      ["idle_hips", 1.5],
      ["idle_stretch", 1],
      ["idle_fidget", 1],
    ],
  },
  batter: {
    rest: "bat_rest",
    habits: [
      ["bat_gloves", 4],
      ["bat_loosen", 4],
      ["bat_twist", 1],
    ],
  },
  infielder: {
    rest: "stand",
    habits: [
      ["field_smooth", 3],
      ["field_punch", 3],
      ["idle_look", 3],
      ["habit_cap", 1.5],
      ["habit_face", 1.5],
      ["habit_spit", 2],
      ["idle_cap", 1],
      ["idle_hips", 1],
      ["idle_fidget", 2],
      ["field_outs", 1],
      ["idle_stretch", 2],
    ],
  },
  outfielder: {
    rest: "stand",
    habits: [
      ["idle_look", 3],
      ["idle_stretch", 3],
      ["habit_spit", 2],
      ["habit_face", 1.5],
      ["habit_cap", 1.5],
      ["idle_hips", 1.5],
      ["field_punch", 2],
      ["idle_cap", 1],
      ["idle_fidget", 2],
      ["field_outs", 1],
    ],
  },
  umpire_plate: {
    rest: "stand",
    habits: [
      ["umpire_count", 3],
      ["idle_look", 2],
      ["idle_hips", 1],
    ],
  },
  umpire_base: {
    rest: "stand",
    habits: [
      ["idle_look", 3],
      ["idle_hips", 2],
      ["habit_face", 1],
      ["habit_cap", 1],
      ["umpire_count", 1],
      ["idle_stretch", 1],
    ],
  },
  runner: {
    rest: "stand",
    habits: [
      ["idle_look", 3],
      ["idle_hips", 2],
      ["idle_stretch", 2],
      ["habit_face", 1.5],
      ["habit_spit", 1.5],
      ["idle_cap", 1],
      ["idle_fidget", 1],
    ],
  },
  coach: {
    rest: "stand",
    habits: [
      ["idle_look", 3],
      ["habit_think", 1.5],
      ["habit_spit", 0.8],
      ["habit_face", 1],
      ["habit_cap", 1],
      ["idle_hips", 1],
      ["idle_fidget", 1],
    ],
  },
  dugout: {
    rest: "stand",
    habits: [
      ["idle_look", 2],
      ["habit_think", 2],
      ["habit_spit", 2],
      ["habit_face", 2],
      ["habit_cap", 1.5],
      ["idle_stretch", 1],
      ["idle_fidget", 1],
    ],
  },
  rail: { rest: "rail_lean", habits: [] },
  bench: { rest: "sit_bench", habits: [["sit_habit", 1]] },
  on_deck: {
    rest: "bat_rest",
    habits: [
      ["bat_loosen", 5],
      ["bat_twist", 3],
      ["bat_gloves", 2],
    ],
  },
};

/** These would look like a tic if they came round again. */
const ONCE: ReadonlySet<MotionName> = new Set([
  "pitch_rosin",
  "field_outs",
  "idle_stretch",
  "habit_spit",
  "habit_think",
]);

/** How many waits leave room for a spit. */
const SPITS = 0.45;

const weigh = (random: Cosmetic, options: Routine["habits"]): MotionName => {
  const total = options.reduce((sum, [, weight]) => sum + weight, 0);
  let left = random.next() * total;
  for (const [motion, weight] of options) {
    left -= weight;
    if (left < 0) return motion;
  }
  return options[options.length - 1][0];
};

export interface IdleOptions {
  /** Whose habits these are: everyone has favourites, and keeps them all game. */
  who?: string;
  /** Moments a camera turns to this person; they are not caught resting if a habit fits. */
  seenAt?: readonly number[];
  /** 0 fresh … 1 worn out: a tired pitcher wipes his face and gets his breath back. */
  worn?: number;
}

/** How much more or less than others someone does each thing. */
const favourites = (habits: Routine["habits"], who?: string): Routine["habits"] =>
  who === undefined
    ? habits
    : habits.map(
        ([motion, weight]) =>
          [motion, weight * cosmeticFor(`habit:${who}:${motion}`).range(0.4, 1.8)] as const,
      );

/**
 * Fills a wait with small actions. `seed` is stable text such as the player and the pitch, so the
 * same wait always looks the same, and two people with different seeds never move in step. Every
 * entry stays on the spot. The first one starts from the kind's resting pose: `stand`,
 * `catcher_crouch` or `bat_rest`.
 */
export const planIdle = (
  kind: IdleKind,
  seed: string,
  from: number,
  until: number,
  { who, seenAt = [], worn = 0 }: IdleOptions = {},
): IdleEntry[] => {
  const { rest, habits: common, break: routine } = ROUTINES[kind];
  const tired: Routine["habits"] = [
    ["pitch_spent", 22 * worn],
    ["habit_face", 7 * worn],
  ];
  const habits = [...favourites(common, who), ...(worn > 0 ? tired : [])];
  const random = cosmeticFor(`idle:${kind}:${seed}`);
  const entries: IdleEntry[] = [];
  const used = new Set<MotionName>();
  let last: MotionName | null = null;
  let t = from;

  const lengthOf = (motion: MotionName, style: number) => getMotionInfo(motion, { style }).duration;
  const add = (motion: MotionName, style: number, seconds: number): void => {
    const t1 = Math.min(until, t + seconds);
    if (t1 - t > 1e-6) entries.push({ motion, t0: t, t1, offset: 0, style });
    t = t1;
  };
  // Resting loops carry real, recorded movement, so they play to their end. Cutting one short
  // after a moment would bring everyone back to the same pose over and over.
  const watched = (seconds: number) => seenAt.some((at) => at >= t && at < t + seconds);
  // Someone short of breath doesn't stand about first.
  const breathless = worn > 0 && random.chance(1.4 * worn);
  // If the camera comes to him later, he gets his breath back then and not before.
  const spentLater = (style: number) =>
    breathless && seenAt.some((at) => at > t + lengthOf("pitch_spent", style) && at < until - 3);
  // Nobody spits every time there is a moment to.
  const spits = random.chance(SPITS);
  if (random.chance(0.5) && !breathless) {
    const style = random.next();
    if (!watched(lengthOf(rest, style))) add(rest, style, lengthOf(rest, style));
  }
  while (t < until) {
    const style = random.next();
    if (routine && !used.has(routine[0]) && random.chance(0.5)) {
      const steps = routine.map((motion) => ({ motion, seconds: lengthOf(motion, style) }));
      if (t + steps.reduce((sum, step) => sum + step.seconds, 0) < until) {
        for (const { motion, seconds } of steps) add(motion, style, seconds);
        used.add(routine[0]);
        continue;
      }
    }
    const fits = habits.filter(
      ([motion]) =>
        (motion !== last || habits.length === 1) &&
        !(ONCE.has(motion) && used.has(motion)) &&
        (spits || motion !== "habit_spit") &&
        (motion !== "pitch_spent" || !spentLater(style)) &&
        t + lengthOf(motion, style) < until,
    );
    // Sometimes just wait: a whole turn of the resting loop, which has a life of its own.
    const idle =
      random.chance(0.45) &&
      !(breathless && entries.length === 0) &&
      !watched(lengthOf(rest, style));
    if (fits.length === 0 || idle) {
      add(rest, style, lengthOf(rest, style));
      continue;
    }
    // The camera is on a tired man: this is when a manager should see it.
    const caught =
      breathless && !used.has("pitch_spent") && watched(lengthOf("pitch_spent", style));
    const spent = fits.filter(([motion]) => caught && motion === "pitch_spent");
    last = weigh(random, spent.length ? spent : fits);
    used.add(last);
    add(last, style, lengthOf(last, style));
  }
  return entries;
};
