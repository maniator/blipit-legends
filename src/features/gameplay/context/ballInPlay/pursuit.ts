import type { Fielder } from "./defense";
import { firstStep, runningTime } from "./defense";
import type { FieldPosition } from "./field";
import { isOutfielder } from "./field";
import type { BallFlight, BallPoint } from "./flight";
import type { Point } from "./playMath";
import { clamp, distanceBetween } from "./playMath";
import type { PlayRng } from "./playRng";
import { choosesToDive } from "./policy";

/** How hard the fielder had to work for the ball. */
export type Effort = "routine" | "running" | "dive" | "leap";

/** The fielder who ends up with the ball, and when and where. */
export interface Fielded {
  fielder: Fielder;
  /** Seconds after contact. */
  time: number;
  spot: Point;
  caught: boolean;
  effort: Effort;
  /** The fielder who dived and missed before someone else got to it. */
  missedDive: Fielder | null;
}

export interface PursuitOptions {
  flight: BallFlight;
  defense: Fielder[];
  outs: number;
  runnersOn: boolean;
  rng: PlayRng;
}

/** Everyone reaches equally far until players have a height. Then these belong on `Fielder`. */
const STANDING_REACH_FT = 3.5;
/** A pitcher follows through off balance, so only a ball right at them is theirs. */
const PITCHER_REACH_FT = 1.5;
const DIVE_REACH_FT = 9;
const CATCH_HEIGHT_FT = 7.5;
const LEAP_HEIGHT_FT = 10;
const DIVE_HEIGHT_FT = 4;
/** With this much time to spare, a play takes only ordinary effort. */
const ROUTINE_SLACK_S = 0.3;
/** Flies in the air this long let the defense sort out who takes it. */
const CAMPED_HANG_S = 2.4;
const MISSED_DIVE_DELAY_S = 2;

interface Chance {
  fielder: Fielder;
  point: BallPoint;
  /** Seconds to spare. Zero or more means the fielder gets there standing up. */
  slack: number;
}

const arrivalAt = (fielder: Fielder, point: Point, reach: number): number =>
  firstStep(fielder) + runningTime(distanceBetween(fielder.spot, point) - reach, fielder.sprint);

/**
 * Who calls for a fly several players can reach. The nearest one takes it, and these
 * seconds of preference let an outfielder call off an infielder who is backing up.
 */
const FLY_PRIORITY: Record<FieldPosition, number> = {
  CF: 0.8,
  LF: 0.6,
  RF: 0.6,
  SS: 0.25,
  "2B": 0.2,
  "3B": 0.2,
  "1B": 0.2,
  C: -0.6,
  P: -2.5,
};

/** The moment in the air that gives this fielder the most time to spare. */
const bestAirChance = (
  fielder: Fielder,
  points: BallPoint[],
  { maxHeight, reach }: { maxHeight: number; reach: number },
): Chance | null => {
  let best: Chance | null = null;
  for (const point of points) {
    if (point.z > maxHeight) continue;
    const slack = point.t - arrivalAt(fielder, point, reach);
    if (!best || slack > best.slack) best = { fielder, point, slack };
  }
  return best;
};

/** The first moment this fielder can meet the ball on the ground. */
const firstGroundChance = (
  fielder: Fielder,
  points: BallPoint[],
  { reach, delay = 0 }: { reach: number; delay?: number },
): Chance | null => {
  let most = -Infinity;
  let first: BallPoint | null = null;
  for (const point of points) {
    const slack = point.t - delay - arrivalAt(fielder, point, reach);
    if (slack < 0) continue;
    first ??= point;
    // Only what happens near the meeting point says how hard the play was.
    if (point.t - first.t <= 0.5 && slack > most) most = slack;
  }
  if (!first) return null;
  // A ball that has come to rest is met when the fielder gets there, not at the next sample.
  const last = points[points.length - 1];
  if (first === last) {
    const time = delay + arrivalAt(fielder, first, reach);
    const resting = points.length > 1 ? points[points.length - 2].t : first.t;
    return { fielder, point: { ...first, t: Math.max(resting, time) }, slack: 0 };
  }
  return { fielder, point: first, slack: most };
};

const effortFor = (slack: number): Effort => (slack >= ROUTINE_SLACK_S ? "routine" : "running");

const pickEarliest = (chances: Chance[]): Chance | null =>
  chances.reduce<Chance | null>(
    (best, chance) => (!best || chance.point.t < best.point.t ? chance : best),
    null,
  );

const presentChances = (chances: Array<Chance | null>): Chance[] =>
  chances.filter((chance): chance is Chance => chance !== null);

/** A catch in the air: standing if anyone can, otherwise a leap or a dive. */
const tryAirCatch = ({
  flight,
  defense,
  outs,
  runnersOn,
  rng,
}: PursuitOptions): { catch: Fielded | null; missedDive: Fielder | null } => {
  const air = flight.path.slice(1, flight.landingIndex);
  const standing = presentChances(
    defense.map((f) =>
      bestAirChance(f, air, { maxHeight: CATCH_HEIGHT_FT, reach: STANDING_REACH_FT }),
    ),
  ).filter((chance) => chance.slack >= 0);

  if (standing.length > 0) {
    const chance =
      flight.hangTime >= CAMPED_HANG_S
        ? standing.reduce((best, c) =>
            c.slack + FLY_PRIORITY[c.fielder.position] >
            best.slack + FLY_PRIORITY[best.fielder.position]
              ? c
              : best,
          )
        : pickEarliest(standing)!;
    const { fielder, point, slack } = chance;
    const effort = effortFor(slack);
    // A catch on the run can still pop out. That is a hit, not an error.
    const holdsOn =
      effort === "routine" || rng(`catch:${fielder.position}`)() < 0.93 + fielder.glove * 0.002;
    if (holdsOn) {
      return {
        catch: { fielder, time: point.t, spot: point, caught: true, effort, missedDive: null },
        missedDive: null,
      };
    }
    return { catch: null, missedDive: null };
  }

  const leap = presentChances(
    defense
      .filter((f) => f.position !== "P" && f.position !== "C")
      .map((f) => bestAirChance(f, air, { maxHeight: LEAP_HEIGHT_FT, reach: 2 })),
  ).filter((chance) => chance.slack >= 0 && chance.point.z > CATCH_HEIGHT_FT);
  const jumper = pickEarliest(leap);
  if (jumper) {
    const { fielder, point } = jumper;
    const stretch = (point.z - CATCH_HEIGHT_FT) / (LEAP_HEIGHT_FT - CATCH_HEIGHT_FT);
    if (rng(`leap:${fielder.position}`)() < 0.7 - stretch * 0.5 + fielder.glove * 0.006) {
      return {
        catch: {
          fielder,
          time: point.t,
          spot: point,
          caught: true,
          effort: "leap",
          missedDive: null,
        },
        missedDive: null,
      };
    }
  }

  const dives = presentChances(
    defense
      .filter((f) => f.position !== "C")
      .map((f) => bestAirChance(f, air, { maxHeight: DIVE_HEIGHT_FT, reach: DIVE_REACH_FT })),
  ).filter((chance) => chance.slack >= 0);
  if (dives.length === 0) return { catch: null, missedDive: null };
  const { fielder, point, slack } = dives.reduce((best, c) => (c.slack > best.slack ? c : best));
  const outfielder = isOutfielder(fielder.position);
  const stretch = clamp(1 - slack / 0.3, 0, 1);
  if (!choosesToDive({ outfielder, stretch, outs, runnersOn })) {
    return { catch: null, missedDive: null };
  }
  if (rng(`dive:${fielder.position}`)() < 0.75 - stretch * 0.5 + fielder.glove * 0.007) {
    return {
      catch: {
        fielder,
        time: point.t,
        spot: point,
        caught: true,
        effort: "dive",
        missedDive: null,
      },
      missedDive: null,
    };
  }
  return { catch: null, missedDive: fielder };
};

/** Works out who gets to the ball first, and whether it is caught. */
export const pursueBall = (options: PursuitOptions): Fielded => {
  const { flight, defense, outs, runnersOn, rng } = options;
  const inAir = tryAirCatch(options);
  if (inAir.catch) return inAir.catch;

  let missedDive = inAir.missedDive;
  const ground = flight.path.slice(flight.landingIndex);
  const standing = pickEarliest(
    presentChances(
      defense.map((f) =>
        firstGroundChance(f, ground, {
          reach: f.position === "P" ? PITCHER_REACH_FT : STANDING_REACH_FT,
          delay: f === missedDive ? MISSED_DIVE_DELAY_S : 0,
        }),
      ),
    ),
  )!;

  // A ball on its way through the infield is worth a dive.
  if (isOutfielder(standing.fielder.position) && !missedDive && flight.hangTime < 1) {
    const dive = pickEarliest(
      presentChances(
        defense
          .filter((f) => !isOutfielder(f.position) && f.position !== "C" && f.position !== "P")
          .map((f) => firstGroundChance(f, ground, { reach: DIVE_REACH_FT })),
      ).filter(({ point }) => point.t < standing.point.t),
    );
    if (dive) {
      const { fielder, point } = dive;
      const short = arrivalAt(fielder, point, STANDING_REACH_FT) - point.t;
      const stretch = clamp(short / 0.35, 0, 1);
      if (choosesToDive({ outfielder: false, stretch, outs, runnersOn })) {
        if (rng(`dive:${fielder.position}`)() < 0.7 - stretch * 0.45 + fielder.glove * 0.007) {
          return {
            fielder,
            time: point.t,
            spot: point,
            caught: false,
            effort: "dive",
            missedDive: null,
          };
        }
        missedDive = fielder;
      }
    }
  }

  return {
    fielder: standing.fielder,
    time: standing.point.t,
    spot: standing.point,
    caught: false,
    effort: effortFor(standing.slack),
    missedDive,
  };
};
