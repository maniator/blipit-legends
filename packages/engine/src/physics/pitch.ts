import type {
  Hand,
  Launch,
  PitchFlight,
  PitchPlan,
  PlateSpot,
  Ratings,
  Strategy,
  SwingAnswer,
} from "../contract";
import { clamp, exp, hypot } from "../math";
import type { Dice } from "../random";

/*
 * A simple pitch, swing and call. Piece 2 ("pitch, swing and call") replaces what is inside
 * these three functions; the rest of the engine only uses their inputs and outputs.
 */

const TYPICAL_SPEED = { fastball: 42, curveball: 35, slider: 37.5, changeup: 37.5 };
/** Seconds from the first move to the release. */
export const WINDUP = 0.9;

/** How much is left of a pitcher after this many pitches: 1 when fresh, never below 0.6. */
export const freshness = (pitches: number, stamina: number): number =>
  clamp(1 - Math.max(0, pitches - 70 - stamina * 1.5) * 0.008, 0.6, 1);

export const throwPitch = (
  plan: PitchPlan,
  pitcher: Ratings,
  batter: Ratings,
  fresh: number,
  dice: Dice,
): PitchFlight => {
  const speed =
    TYPICAL_SPEED[plan.kind] * (0.94 + 0.06 * fresh) * (1 + pitcher.velocity * 0.002) +
    dice.normal("speed") * 0.6;
  const wide = 0.66 * (1 - pitcher.control * 0.012) * (1.6 - 0.6 * fresh);
  const spot = {
    x: plan.target.x + dice.normal("missX") * wide,
    y: plan.target.y + dice.normal("missY") * wide,
  };
  const fooled =
    (plan.kind === "fastball" ? 0.36 : 0.52) *
    (1 + pitcher.movement * 0.012) *
    (1 - batter.contact * 0.012);
  return {
    kind: plan.kind,
    speed,
    arrives: 17 / speed,
    spot,
    seen: {
      x: spot.x + dice.normal("seenX") * fooled,
      y: spot.y + dice.normal("seenY") * fooled,
    },
  };
};

/** The batter's guess of when the ball gets there; off-speed pitches fool it more. */
export const guessArrival = (flight: PitchFlight, batter: Ratings, dice: Dice): number =>
  flight.arrives +
  dice.normal("timing") *
    (flight.kind === "fastball" ? 0.0125 : 0.0165) *
    (1 - batter.contact * 0.012);

export type SwingResult = { hit: "miss" } | { hit: "foul" } | { hit: "fair"; launch: Launch };

const POWER: Record<Strategy, number> = {
  balanced: 0,
  aggressive: 0.5,
  patient: 0,
  contact: -1.5,
  power: 2,
};

/** Contact follows from when and where the bat came through, never from a hit-or-out roll. */
export const swingAt = (
  flight: PitchFlight,
  swing: Extract<SwingAnswer, { swing: true }>,
  batter: Ratings,
  side: Hand,
  strategy: Strategy,
  dice: Dice,
): SwingResult => {
  const late = swing.at - flight.arrives;
  const above = swing.aim.y - flight.spot.y;
  const beside = swing.aim.x - flight.spot.x;
  const off = hypot(late / 0.021, hypot(above / 0.86, beside / 1.25));
  if (off > 1.14) return { hit: "miss" };
  // Only a piece of it.
  if (off > 0.94) return { hit: "foul" };
  const square = 1 - off * off;
  const pull = side === "R" ? -1 : 1;
  const spray = pull * (-late * 4600 + 6) + dice.normal("spray") * 13;
  // A bat over the ball drives it down, a bat under it lifts it.
  const angle = 12 - above * 60 + dice.normal("angle") * 11;
  const speed = clamp(
    23.5 + 18 * square + batter.power * 0.12 + POWER[strategy] + dice.normal("exit") * 3,
    12,
    53,
  );
  if (Math.abs(spray) > 45 || angle > 72 || angle < -55) return { hit: "foul" };
  return { hit: "fair", launch: { speed, angle, spray } };
};

export const buntAt = (flight: PitchFlight, batter: Ratings, dice: Dice): SwingResult => {
  const reach = hypot(flight.spot.x, flight.spot.y);
  const roll = dice.chance("bunt") + Math.max(0, reach - 1) * 0.4 - batter.contact * 0.005;
  if (roll > 0.92) return { hit: "miss" };
  if (roll > 0.68) return { hit: "foul" };
  return {
    hit: "fair",
    launch: {
      speed: 11 + dice.normal("exit") * 2,
      angle: roll > 0.62 ? 50 : -20,
      spray: dice.chance("spray") < 0.5 ? -32 : 32,
    },
  };
};

export const isStrike = (spot: PlateSpot): boolean =>
  Math.abs(spot.x) <= 1 && Math.abs(spot.y) <= 1;
/** How far a pitch is from the edge of the zone, inside or out. */
const fromEdge = (spot: PlateSpot): number => {
  const x = Math.abs(spot.x) - 1;
  const y = Math.abs(spot.y) - 1;
  return x > 0 && y > 0 ? hypot(x, y) : Math.abs(Math.max(x, y));
};
/** The umpire sees it right more often the farther it is from the edge. */
export const umpireSeesStrike = (spot: PlateSpot, dice: Dice): boolean => {
  const wrong = dice.chance("umpire") < 0.45 * exp(-fromEdge(spot) / 0.13);
  return isStrike(spot) !== wrong;
};
/** A pitch far enough inside to touch the batter. Positive x is first base side. */
export const hitsBatter = (spot: PlateSpot, side: Hand): boolean =>
  (side === "R" ? -spot.x : spot.x) > 2.55 && Math.abs(spot.y) < 1.8;
/** Chance that the catcher doesn't hold on to it. */
export const getsAway = (spot: PlateSpot, catcher: Ratings): number =>
  (spot.y < -1.7 ? 0.12 : 0.0025) * (1 - catcher.fielding * 0.02);
