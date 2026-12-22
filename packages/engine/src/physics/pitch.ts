import type { Hand, PitchFlight, PitchPlan, PlateSpot, Ratings, SeenPitch } from "../contract";
import { clamp, keep } from "../math";
import type { Dice } from "../random";
import { outsideBy } from "./umpire";

const TYPICAL_SPEED = { fastball: 42, curveball: 35, slider: 37.5, changeup: 37.5 };
/** Seconds from the first move to the release. */
export const WINDUP = 0.9;

/** How much is left of a pitcher after this many pitches: 1 when fresh, never below 0.6. */
export const freshness = (pitches: number, stamina: number): number =>
  clamp(1 - Math.max(0, pitches - 70 - stamina * 1.5) * 0.008, 0.6, 1);

/** How far a pitch ends up from where it was aimed, for an average pitcher. */
const SCATTER = { x: 0.62, y: 0.62 };
/** How much higher than it ends up a pitch looks on the way in, and how hard it is to read. */
const LOOK = {
  fastball: { drop: -0.04, blur: 0.27 },
  slider: { drop: 0.12, blur: 0.36 },
  curveball: { drop: 0.16, blur: 0.36 },
  changeup: { drop: 0.12, blur: 0.34 },
};

/** How much harder each pitch is to read from the side the batter stands on, and easier from the other. */
const SIDE = { fastball: 0.05, slider: 0.12, curveball: 0.07, changeup: 0.01 };

export interface PitchBy {
  pitcher: Ratings;
  batter: Ratings;
  /** The pitcher throws from the side the batter stands on. */
  sameSide: boolean;
  /** What is left of the pitcher, from `freshness`. */
  fresh: number;
}

export const throwPitch = (
  plan: PitchPlan,
  { pitcher, batter, sameSide, fresh }: PitchBy,
  dice: Dice,
): PitchFlight => {
  const speed = keep(
    TYPICAL_SPEED[plan.kind] * (0.93 + 0.07 * fresh) * (1 + pitcher.velocity * 0.002) +
      dice.normal("speed") * 0.6,
    3,
  );
  const wide = (1 - pitcher.control * 0.006) * (1.3 - 0.3 * fresh);
  const spot = {
    x: keep(plan.target.x + dice.normal("missX") * SCATTER.x * wide, 4),
    y: keep(plan.target.y + dice.normal("missY") * SCATTER.y * wide, 4),
  };
  const { drop, blur } = LOOK[plan.kind];
  const break_ = (1 + pitcher.movement * 0.007) * (0.88 + 0.12 * fresh);
  const side = 1 + (sameSide ? 1 : -1) * SIDE[plan.kind];
  const fooled = blur * break_ * side * (1 - batter.contact * 0.009);
  return {
    kind: plan.kind,
    speed,
    arrives: keep(17 / speed, 4),
    spot,
    seen: {
      x: keep(spot.x + dice.normal("seenX") * fooled, 4),
      y: keep(spot.y + drop * break_ + dice.normal("seenY") * fooled, 4),
    },
  };
};

/** Where the ball seems to be going once it is nearly there, too late for anything but holding up. */
export const lateLook = ({ spot }: PitchFlight, batter: Ratings, dice: Dice): PlateSpot => {
  const blur = 0.2 * (1 - batter.contact * 0.009);
  return { x: spot.x + dice.normal("lateX") * blur, y: spot.y + dice.normal("lateY") * blur };
};

/** How far the last pitch pulls a batter's timing toward its own speed. */
const LEAN = 0.08;
/** Seconds a batter's timing is off, for a pitch of ordinary speed. */
const TIMING = { fastball: 0.0136, slider: 0.0142, curveball: 0.0152, changeup: 0.0152 };

/**
 * The batter's guess of when the ball gets there. Harder pitches leave less time to judge, and a
 * batter who has just seen a fastball is early on a changeup.
 */
export const guessArrival = (
  flight: PitchFlight,
  batter: Ratings,
  before: readonly SeenPitch[],
  dice: Dice,
): number => {
  const typical = TYPICAL_SPEED[flight.kind];
  const last = before[before.length - 1];
  const lean = last ? 17 / TYPICAL_SPEED[last.kind] - 17 / typical : 0;
  const faster = (flight.speed / typical) * (flight.speed / typical);
  // Multiplied out, because browsers may differ in the last digit of a power.
  const hard = faster * faster * faster;
  return (
    flight.arrives +
    lean * LEAN +
    dice.normal("timing") * TIMING[flight.kind] * hard * (1 - batter.contact * 0.009)
  );
};

/** A pitch far enough inside to touch the batter. Positive x is first base side. */
export const hitsBatter = (spot: PlateSpot, side: Hand): boolean =>
  (side === "R" ? -spot.x : spot.x) > 2.18 && Math.abs(spot.y) < 2.2;
/** Chance that the catcher doesn't hold on to it. */
export const getsAway = (spot: PlateSpot, catcher: Ratings): number =>
  (spot.y < -1.7 ? 0.12 : 0.0025) * (1 - catcher.fielding * 0.02);

/** Chance that a tip stays in the catcher's glove. */
export const holdsTip = (spot: PlateSpot, catcher: Ratings): number =>
  (outsideBy(spot) > 0.5 ? 0.45 : 0.75) * (1 + catcher.fielding * 0.004);
