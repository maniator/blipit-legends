import type { BallPath, Track } from "@blipit/engine";
import type { Vec3 } from "@blipit/scene3d/field/geometry";
import { BALL_RADIUS } from "@blipit/scene3d/field/geometry";
import type { BallSegment } from "@blipit/scene3d/timeline/types";

/** Ticks of the engine in a second. */
export const TICKS = 50;

/** Where the ball was at a moment of the script. */
export interface BallKey {
  t: number;
  at: Vec3;
}

type Flight = Extract<BallSegment, { kind: "flight" }>;

/** Metres that a ball on the ground is off it, by rounding. */
const ON_GROUND = BALL_RADIUS + 0.01;

/** One smooth flight or roll through all of these, exact at both ends. */
const smoothly = (keys: BallKey[]): Flight => {
  const [first, last] = [keys[0], keys[keys.length - 1]];
  const long = Math.max(1e-6, last.t - first.t);
  const accel = [0, 1, 2].map((n) => {
    let [above, below] = [0, 0];
    for (const { t, at } of keys) {
      const s = t - first.t;
      const straight = first.at[n] + ((last.at[n] - first.at[n]) * s) / long;
      const bend = (s * s - s * long) / 2;
      above += bend * (at[n] - straight);
      below += bend * bend;
    }
    return below > 1e-9 ? above / below : 0;
  }) as unknown as Vec3;
  return { t0: first.t, t1: last.t, kind: "flight", from: first.at, to: last.at, accel };
};

/** Metres between two samples from which a turn is a wall, and not a ball about to lie still. */
const MOVING = 0.4;

/** True when the ball comes off a wall here: no roll or flight turns that sharply. */
const cameOff = (keys: BallKey[], i: number): boolean => {
  const [before, here, after] = [keys[i - 1].at, keys[i].at, keys[i + 1].at];
  const [inX, inZ] = [here[0] - before[0], here[2] - before[2]];
  const [outX, outZ] = [after[0] - here[0], after[2] - here[2]];
  const [fast, back] = [Math.hypot(inX, inZ), Math.hypot(outX, outZ)];
  return Math.min(fast, back) > MOVING && inX * outX + inZ * outZ < 0.7 * fast * back;
};

/** The way through these points: one stretch from bounce to bounce, off a wall too, and one along the ground. */
export const legsThrough = (keys: BallKey[]): Flight[] => {
  const low = keys.map(({ at }) => at[1] <= ON_GROUND);
  const turns = keys.flatMap((_, i) => {
    const end = i === 0 || i === keys.length - 1;
    // On the ground and off it again, or the other way round.
    return end || cameOff(keys, i) || (low[i] && !(low[i - 1] && low[i + 1])) ? [i] : [];
  });
  return turns.slice(1).map((to, i) => smoothly(keys.slice(turns[i], to + 1)));
};

const onField = ([x, height, z]: readonly [number, number, number]): Vec3 => [
  x,
  Math.max(BALL_RADIUS, height),
  z,
];

const between = (a: BallKey, b: BallKey, t: number): BallKey => {
  const k = (t - a.t) / Math.max(1e-6, b.t - a.t);
  const at = [0, 1, 2].map((n) => a.at[n] + (b.at[n] - a.at[n]) * k) as unknown as Vec3;
  return { t, at };
};

/** The part of a way from one moment to another. */
export const partOf = (keys: BallKey[], from: number, until: number): BallKey[] => {
  const at = (t: number): BallKey => {
    const after = keys.findIndex((key) => key.t >= t);
    if (after === 0) return { t, at: keys[0].at };
    if (after < 0) return { t, at: keys[keys.length - 1].at };
    return between(keys[after - 1], keys[after], t);
  };
  const inside = keys.filter(({ t }) => t > from + 1e-3 && t < until - 1e-3);
  return [at(from), ...inside, at(until)];
};

/** A batted ball's way as the engine worked it out, from the spot where the bat met it. */
export const battedKeys = (
  { points }: BallPath,
  { t0, from }: { t0: number; from: Vec3 },
): BallKey[] =>
  points.map(([tick, x, height, z], i) => ({
    t: t0 + tick / TICKS,
    at: i === 0 ? from : onField([x, height, z]),
  }));

/** Where the ball was all through the play, a tenth of a second apart. */
export const trackedKeys = ({ rows, from, every }: Track, t0: number): BallKey[] =>
  rows.map((row, i) => {
    const [x, height, z] = row.slice(-3);
    return {
      t: t0 + (from + i * every) / TICKS,
      at: onField([x / 100, height / 100, z / 100]),
    };
  });

/** Metres a second, every second, that a falling ball gets faster. */
const GRAVITY = 9.81;
/** Seconds in which a ball that got away goes over from where we saw it to where the engine has it. */
const STRAIGHTENS = 0.5;

/** The way of a pitch that got away: it comes down from the mitt, and then it rolls. */
export const dropsFrom = (keys: BallKey[], from: Vec3): BallKey[] =>
  keys.map(({ t, at }, i) => {
    if (i === 0) return { t, at: from };
    const since = t - keys[0].t;
    const left = Math.max(0, 1 - since / STRAIGHTENS);
    const off = (n: 0 | 2): number => at[n] + (from[n] - keys[0].at[n]) * left;
    return { t, at: [off(0), Math.max(at[1], from[1] - (GRAVITY * since ** 2) / 2), off(2)] };
  });

/**
 * The samples of a ball that somebody picks up at `t`. The one after that is in their hands
 * already, so where it was at the end comes from the last two before.
 */
export const untilPicked = (
  keys: BallKey[],
  { since, t }: { since: number; t: number },
): BallKey[] => {
  const before = keys.filter((key) => key.t < t - 1e-3);
  // Too soon after the last touch to know which way it was going.
  if (before.filter((key) => key.t > since - 1e-3).length < 2) return keys;
  const [one, last] = before.slice(-2);
  const k = (t - last.t) / (last.t - one.t);
  const on = (n: 0 | 1 | 2): number => last.at[n] + (last.at[n] - one.at[n]) * k;
  return [...before, { t, at: onField([on(0), on(1), on(2)]) }];
};
