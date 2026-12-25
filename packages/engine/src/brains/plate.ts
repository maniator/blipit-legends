import type {
  AskMap,
  Hand,
  PitchKind,
  PitchPlan,
  PlateSpot,
  Ratings,
  SeenPitch,
  Strategy,
  SwingAnswer,
} from "../contract";
import { exp } from "../math";
import type { Arsenal, Weapon } from "../people";

/*
 * What the pitcher throws and what the batter swings at. Tables run by balls, then strikes.
 */
type ByCount = readonly (readonly [number, number, number])[];
interface Count {
  balls: number;
  strikes: number;
}
const at = (table: ByCount, { balls, strikes }: Count): number => table[balls]![strikes]!;

/** Numbers from 0 up to 1 that stand for a mood. Brains never draw their own. */
export interface PitchMood {
  kind: number;
  /** In the zone, just off it, or nowhere near. */
  plan: number;
  side: number;
  height: number;
}

/** What a pitcher has in mind when choosing. */
export interface PitcherView extends Count {
  throws: Hand;
  bats: Hand;
  ratings: Ratings;
  /** What this pitcher knows how to throw. */
  arsenal: Arsenal;
  /** What this batter has seen from this pitcher so far. */
  thrown: readonly SeenPitch[];
}

const FASTBALLS: ByCount = [
  [0.6, 0.49, 0.47],
  [0.62, 0.5, 0.44],
  [0.74, 0.62, 0.48],
  [0.95, 0.8, 0.64],
];
/** How well each pitch suits a batter on the pitcher's own side, and one on the other. */
const SUITS: Record<"same" | "opposite", Record<PitchKind, number>> = {
  same: {
    ...{ fastball: 1, sinker: 1.75, cutter: 0.9 },
    ...{ slider: 0.64, curveball: 0.33, changeup: 0.17, splitter: 0.22 },
  },
  opposite: {
    ...{ fastball: 1.1, sinker: 0.8, cutter: 1.1 },
    ...{ slider: 0.33, curveball: 0.34, changeup: 0.47, splitter: 0.32 },
  },
};
/** Share of pitches aimed just off the zone, to be chased. */
const CHASES: ByCount = [
  [0.14, 0.31, 0.48],
  [0.1, 0.24, 0.48],
  [0.06, 0.13, 0.32],
  [0, 0.06, 0.14],
];
/** Share of pitches that are only shown, well away from the zone. */
const WASTES: ByCount = [
  [0, 0.03, 0.18],
  [0, 0, 0.08],
  [0, 0, 0.01],
  [0, 0, 0],
];

const chooseKind = (
  { throws, bats, ratings, arsenal, thrown, ...count }: PitcherView,
  mood: number,
): PitchKind => {
  const last = thrown[thrown.length - 1];
  const suits = SUITS[throws === bats ? "same" : "opposite"];
  const hard = at(FASTBALLS, count) + ratings.velocity * 0.003;
  const shareOut = (weapons: readonly Weapon[], whole: number): [PitchKind, number][] => {
    const wants = weapons.map(({ kind, share }) => share * suits[kind]);
    const all = wants.reduce((sum, want) => sum + want, 0);
    return weapons.map(({ kind }, i) => [kind, (whole * wants[i]!) / all]);
  };
  const weights = [...shareOut(arsenal.hard, hard), ...shareOut(arsenal.soft, 1 - hard)];
  // What just fooled him is worth another look. Otherwise, show him something else.
  for (const weight of weights)
    if (weight[0] === last?.kind) weight[1] *= last.call === "swingingStrike" ? 1.3 : 0.75;
  let left = mood * weights.reduce((sum, [, weight]) => sum + weight, 0);
  for (const [kind, weight] of weights) {
    left -= weight;
    if (left < 0) return kind;
  }
  return weights[0]![0];
};

/** The pitches that are thrown hard. The rest live off looking like them. */
const HARD: readonly PitchKind[] = ["fastball", "sinker", "cutter"];

/** What the pitcher throws next, and where to. */
export const pitcherBrain = (view: PitcherView, mood: PitchMood): PitchPlan => {
  const { throws, bats, thrown } = view;
  const last = thrown[thrown.length - 1]?.spot;
  const kind = chooseKind(view, mood.kind);
  const away = bats === "R" ? 1 : -1;
  const glove = throws === "R" ? 1 : -1;
  const isHard = HARD.includes(kind);
  // Only a straight fastball beats anyone up high.
  const rises = kind === "fastball";
  // A fastball works both sides, away more often. Breaking balls and cutters leave toward the
  // glove, the others toward the arm.
  const home = rises ? away : ["sinker", "changeup", "splitter"].includes(kind) ? -glove : glove;
  // The other side from last time, more often than not.
  const stays = (rises ? 0.6 : 0.75) - (last && last.x * home > 0.3 ? 0.15 : 0);
  const side = mood.side < stays ? home : -home;
  const waste = at(WASTES, view);
  const chase = at(CHASES, view);
  const target: PlateSpot = { x: 0, y: 0 };
  if (mood.plan < waste) {
    target.x = side * 0.9;
    target.y = rises ? 2 : -2.1;
  } else if (mood.plan < waste + chase) {
    if (rises && mood.height < 0.5) {
      target.x = away * 1.3;
      target.y = mood.height * 2 - 0.6;
    } else {
      target.x = side * 0.7;
      target.y = rises ? 1.3 : -1.35;
    }
  } else {
    const edge = view.balls === 3 && view.strikes < 2 ? 0.58 : 0.66;
    // Up after a low one, down after a high one.
    const lift = last ? (last.y > 0.3 ? -0.2 : last.y < -0.3 ? 0.2 : 0) : 0;
    target.x = side * edge;
    target.y = rises
      ? (mood.height * 2 - 1) * edge + lift
      : isHard
        ? (0.55 - 1.55 * mood.height) * edge + lift
        : (-0.15 - 0.85 * mood.height) * edge + lift / 2;
  }
  return { kind, target };
};

/** How often a batter goes after a pitch down the middle. */
const GOES: ByCount = [
  [0.55, 0.88, 0.94],
  [0.72, 0.89, 0.93],
  [0.7, 0.89, 0.93],
  [0.16, 0.85, 0.94],
];
/** How far from the middle a pitch is as likely as not to be left alone. */
const LIMIT: ByCount = [
  [1.13, 1.27, 1.39],
  [1.11, 1.27, 1.41],
  [1.09, 1.27, 1.44],
  [0.8, 1.18, 1.44],
];
const TEMPER: Record<Strategy, { goes: number; limit: number }> = {
  balanced: { goes: 1, limit: 0 },
  aggressive: { goes: 1.12, limit: 0.1 },
  patient: { goes: 0.89, limit: -0.09 },
  contact: { goes: 1.04, limit: 0.03 },
  power: { goes: 1, limit: 0 },
};
/** How suddenly the interest in a pitch falls off around the limit. */
const FALLS = 0.2;

/**
 * Swing or not, from what the batter sees on the way in. `timing` is the batter's own guess, and
 * `mood` runs from 0 up to 1. A better hitter, by `contact`, chases less.
 */
export const batterBrain = (
  sees: AskMap["swing"]["context"],
  strategy: Strategy,
  timing: number,
  mood: number,
  contact: number,
): SwingAnswer => {
  const { seen, sign } = sees;
  if (sign === "take") return { swing: false };
  // Swing away means swing. A 3-0 take sign is the other button.
  if (sign === "swing") return { swing: true, at: timing, aim: { x: seen.x, y: seen.y } };
  const far = Math.max(Math.abs(seen.x), Math.abs(seen.y));
  // Told to bunt, but not at one far outside or at the eyes.
  if (sign === "bunt") return far > 1.4 || seen.y > 1.1 ? { swing: false } : { swing: "bunt" };
  const temper = TEMPER[strategy];
  let goes = at(GOES, sees) * temper.goes;
  // A good hitter picks his pitch, but with two strikes he fights off what is close.
  let limit = at(LIMIT, sees) + temper.limit - contact * (sees.strikes === 2 ? 0 : 0.004);
  if (sign === "protect") [goes, limit] = [1, limit + 0.12];
  const chance = Math.min(goes, 1) / (1 + exp((far - limit) / FALLS));
  if (mood >= chance) return { swing: false };
  return { swing: true, at: timing, aim: { x: seen.x, y: seen.y } };
};
