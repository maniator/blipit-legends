import type { DefensivePosition, GroundPoint, Vec3 } from "@blipit/scene3d/field/geometry";
import {
  BALL_RADIUS,
  distance,
  FENCE_HEIGHT,
  fenceDistance,
  HOME,
  yawToward,
} from "@blipit/scene3d/field/geometry";
import { getMotionPoint } from "@blipit/scene3d/motion";
import type { MotionName } from "@blipit/scene3d/motion/types";
import { flight, flightPosition, hops } from "@blipit/scene3d/timeline/ballistics";
import type { Cosmetic } from "@blipit/scene3d/timeline/cosmetic";
import type { BallSegment, BattedDirection } from "@blipit/scene3d/timeline/types";
import type { PitchEvent } from "@feat/gameplay/context/playEvents";
import { battedBallOf } from "@feat/gameplay/context/playEvents";

import { leadOf, upAgain } from "./handling";
import { intoTheSeats } from "./intoTheSeats";
import type { Secured } from "./recordedPlay";
import { diveAt, recordedCatch, recordedGrounder, recordedSpot } from "./recordedPlay";
import { offsetBy } from "./route";

/**
 * Illustrates where a ball already ruled a hit or an out went. Who fields it and which way it
 * goes come from the simulator, and so do dives, leaps and where a ball was caught. The rest of
 * the distance and pace is cosmetic: deterministic for a play, never reported as measurements.
 * Bunts have no record, so all of it is cosmetic.
 */
export interface BattedPlan {
  segments: BallSegment[];
  fielder: DefensivePosition;
  /** When and where the ball reaches a glove; null for a home run. */
  fielded: ({ t: number } & Omit<Secured, "time">) | null;
  /** A fielder who gives it a try and just misses. */
  beaten: ({ by: DefensivePosition; t: number } & Omit<Secured, "time">) | null;
  /** A ball that comes out of the glove first; `fielded` is when it is picked up again. */
  bobble?: { t: number; at: Vec3 };
  /** Home run: when it clears the wall. */
  clears: number | null;
  /** Radians; 0 = center field, positive toward right. */
  angle: number;
}

interface Origin {
  t: number;
  at: Vec3;
  spots: Record<DefensivePosition, GroundPoint>;
  throws: Record<DefensivePosition, "L" | "R">;
  pull: -1 | 1;
}

/** What the simulator recorded about this ball; null for bunts and older saves. */
type Struck = Origin & {
  ball: ReturnType<typeof battedBallOf>;
  result: PitchEvent["result"];
};

const RUN = 6.4;
const REACTION = 0.45;

const along = (angle: number, metres: number, y = BALL_RADIUS): Vec3 => [
  Math.sin(angle) * metres,
  y,
  -Math.cos(angle) * metres,
];
const angleOf = (p: GroundPoint): number => Math.atan2(p[0], -p[1]);
export const directionOf = (angle: number): BattedDirection["toward"] => {
  const deg = (angle * 180) / Math.PI;
  if (deg < -27) return "left";
  if (deg < -10) return "left_center";
  if (deg <= 10) return "center";
  return deg <= 27 ? "right_center" : "right";
};

const OUTFIELD = ["LF", "CF", "RF"] as const;
const nearest = (
  at: GroundPoint,
  roles: readonly DefensivePosition[],
  spots: Origin["spots"],
): DefensivePosition =>
  [...roles].sort((a, b) => distance(spots[a], at) - distance(spots[b], at))[0];

const catchPoint = (motion: MotionName, side: "L" | "R"): Vec3 =>
  getMotionPoint(motion, "catch", { side }) ?? [0, 1.5, 0.5];
const ownReach = (motion: MotionName): number => {
  const [x, , z] = catchPoint(motion, "R");
  return Math.hypot(x, z);
};

const fielderAt = ({ spots, throws }: Origin, position: DefensivePosition) => ({
  position,
  spot: spots[position],
  throws: throws[position],
});

const airMotion = (hang: number, difficulty: number): MotionName =>
  difficulty > 0.6 && hang > 1.8 ? "field_catch_run" : "field_catch_high";

/** How far a fielder can go before starting this catch. */
const airRange = (motion: MotionName, hang: number, difficulty: number): number =>
  Math.max(0, hang - REACTION - leadOf(motion) - 0.2) * RUN * Math.min(0.92, difficulty);

/** A fly or liner caught in the air, by someone who has to go and get it. */
const caught = (
  origin: Struck,
  fielder: DefensivePosition,
  { hang, difficulty, vary }: { hang: number; difficulty: number; vary: Cosmetic },
): BattedPlan => {
  const { ball } = origin;
  const secured = ball?.caught ? recordedCatch(fielderAt(origin, fielder), ball) : null;
  if (secured) {
    const { time, ...how } = secured;
    const t = origin.t + time;
    return {
      segments: [flight(origin.t, t, origin.at, how.at)],
      fielder,
      fielded: { t, ...how },
      beaten: null,
      clears: null,
      angle: angleOf([how.at[0], how.at[2]]),
    };
  }
  const spot = origin.spots[fielder];
  const motion = airMotion(hang, difficulty);
  const run = airRange(motion, hang, difficulty);
  const heading = vary.range(0, Math.PI * 2);
  const stand: GroundPoint = [spot[0] + Math.cos(heading) * run, spot[1] + Math.sin(heading) * run];
  const [x, height, z] = catchPoint(motion, origin.throws[fielder]);
  // Facing home, the glove meets the ball exactly where the motion puts it.
  let at = offsetBy(stand, yawToward(stand, HOME), x, z);
  const limit = fenceDistance(angleOf(at)) - 1.5;
  const depth = distance(at, HOME);
  if (depth > limit) at = [(at[0] * limit) / depth, (at[1] * limit) / depth];
  const end: Vec3 = [at[0], height, at[1]];
  const t = origin.t + hang;
  return {
    segments: [flight(origin.t, t, origin.at, end)],
    fielder,
    fielded: { t, at: end, motion },
    beaten: null,
    clears: null,
    angle: angleOf(at),
  };
};

/** A ball that dies in front of the plate, for the catcher to come out and get. */
const inFrontOfPlate = (origin: Struck, angle: number, vary: Cosmetic): BattedPlan => {
  // A hit rolls on until it is too late.
  const metres = origin.result === "single" ? vary.range(8.5, 10) : vary.range(4, 6);
  const at = along(angle, metres, 0.16);
  const first = along(angle, metres * 0.4);
  const land = origin.t + 0.25;
  const run = distance(origin.spots.C, [at[0], at[2]]) / RUN;
  const t = origin.t + REACTION + run + leadOf("field_ground") + 0.3;
  return {
    segments: [flight(origin.t, land, origin.at, first), ...hops(land, t, first, at, 3)],
    fielder: "C",
    fielded: { t, at, motion: "field_ground" },
    beaten: null,
    clears: null,
    angle,
  };
};

/** Hit on the ground hard to one side, and dived for. */
const divingStop = (origin: Struck, fielder: DefensivePosition): BattedPlan | null => {
  const { ball } = origin;
  if (ball?.effort !== "dive" || !ball.fieldedAt || ball.fielder?.position !== fielder) return null;
  const dive = diveAt(fielderAt(origin, fielder), {
    ground: recordedSpot(ball.fieldedAt),
    time: Math.max(0.6, ball.fieldedAt.time),
    height: 0.2,
  });
  const { time, ...how } = dive;
  const t = origin.t + time;
  const angle = angleOf([how.at[0], how.at[2]]);
  const metres = Math.hypot(how.at[0], how.at[2]);
  const first = along(angle, Math.min(metres * 0.3, 9));
  const land = origin.t + Math.min(0.42, time * 0.3);
  return {
    segments: [flight(origin.t, land, origin.at, first), ...hops(land, t, first, how.at, 4)],
    fielder,
    fielded: { t, ...how },
    beaten: null,
    clears: null,
    angle,
  };
};

/** Seconds from a ball coming out of the glove to having it in hand. */
const FUMBLES = 1.25;

/** Picked up where and when the simulator says, late enough to explain a hit or an error. */
const asRecorded = (
  origin: Struck,
  fielder: DefensivePosition,
  vary: Cosmetic,
): BattedPlan | null => {
  const { ball, result } = origin;
  if (!ball || ball.fielder?.position !== fielder) return null;
  const fumbled = result === "reached_on_error" && ball.error?.kind === "bobble";
  const secured = recordedGrounder(fielderAt(origin, fielder), ball, {
    // A throw that gets away was in time; everything else that is no out came too late.
    late: result === "single" || fumbled ? vary.range(0.12, 0.4) : null,
    fumbles: fumbled ? FUMBLES : 0,
  });
  if (!secured) return null;
  const { time, ...how } = secured;
  const t = origin.t + time;
  const [x, , z] = how.at;
  const angle = angleOf([x, z]);
  const metres = Math.hypot(x, z);
  const first = along(angle, Math.min(metres * 0.3, 9));
  const land = origin.t + Math.min(0.42, time * 0.3);
  const pace = metres / time;
  const bounces = pace < 12 ? 3 : pace < 18 ? 5 : 4;
  const segments = [
    flight(origin.t, land, origin.at, first),
    ...hops(land, t, first, how.at, bounces),
  ];
  const beaten = ball.missedDive?.position === fielder ? null : missedDive(origin, segments, { angle, down: how.at }); // prettier-ignore
  const common = { fielder, beaten, clears: null, angle };
  if (!fumbled) return { ...common, segments, fielded: { t, ...how } };
  // Off the heel of the glove, back toward the plate and a little to one side.
  const side = vary.range(0.25, 0.5) * vary.pick([-1, 1]);
  const away = along(angle + side / metres, metres - vary.range(0.8, 1.1), 0.14);
  const drops = t + 0.55;
  return {
    ...common,
    segments: [
      ...segments,
      ...hops(t, drops, how.at, away, 2),
      { t0: drops, t1: t + FUMBLES, kind: "dead", at: away },
    ],
    bobble: { t, at: how.at },
    fielded: { t: t + FUMBLES, at: away, motion: "field_ground" },
  };
};

/** On the ground to an infielder. */
const grounder = (
  origin: Struck,
  fielder: DefensivePosition,
  { pace, toward, vary }: { pace: number; toward: number | null; vary: Cosmetic },
): BattedPlan => {
  if (fielder === "C") return inFrontOfPlate(origin, toward ?? vary.range(-0.5, 0.5), vary);
  const seen = divingStop(origin, fielder) ?? asRecorded(origin, fielder, vary);
  if (seen) return seen;
  const spot = origin.spots[fielder];
  const base = angleOf(spot);
  const depth = distance(spot, HOME);
  const wantCharge = pace < 18 ? vary.range(3, 7) : vary.range(0, 1.5);
  const wantLateral = vary.range(-4.8, 4.8);
  // Only as far as they can get before the ball does.
  const time = Math.max(2.5, depth - wantCharge) / pace - REACTION - leadOf("field_ground");
  const budget = Math.max(0.15, time * 5.4);
  const scale = Math.min(1, budget / Math.hypot(wantCharge, wantLateral));
  const lateral = wantLateral * scale;
  const metres = Math.max(3, depth - wantCharge * scale - ownReach("field_ground"));
  const angle = base + lateral / metres;
  const t = origin.t + metres / pace;
  const backhand = origin.throws[fielder] === "R" ? lateral < -1.4 : lateral > 1.4;
  const at = along(angle, metres, 0.16);
  const bounces = pace < 12 ? 3 : pace < 18 ? 5 : 4;
  const first = along(angle, Math.min(metres * 0.3, 9));
  const land = origin.t + Math.min(0.42, (metres / pace) * 0.3);
  return {
    segments: [flight(origin.t, land, origin.at, first), ...hops(land, t, first, at, bounces)],
    fielder,
    fielded: { t, at, motion: backhand ? "field_backhand" : "field_ground" },
    beaten: null,
    clears: null,
    angle,
  };
};

/** Seconds in the air from which a missed dive was made at the ball coming down. */
const COMES_DOWN = 1;
/** Closest to someone's feet that a ball gets by them, metres. */
const TOO_CLOSE = 1;

/** Whoever the simulator says dived for the ball and missed it. */
const missedDive = (
  origin: Struck,
  segments: BallSegment[],
  { angle, down }: { angle: number; down: Vec3 },
): BattedPlan["beaten"] => {
  const { ball } = origin;
  const by = ball?.missedDive?.position;
  if (!ball || !by) return null;
  const fielder = fielderAt(origin, by);
  if (ball.hangTime >= COMES_DOWN) {
    const { time, ...how } = diveAt(fielder, {
      ground: [down[0], down[2]],
      time: segments[0].t1 - origin.t,
    });
    return { by, t: origin.t + time, ...how };
  }
  // On the ground: when the ball passes at the depth where they play.
  const depth = distance(fielder.spot, HOME);
  const at = along(angle, depth, 0.3);
  if (distance(fielder.spot, [at[0], at[2]]) < TOO_CLOSE) return null;
  for (const seg of segments) {
    for (let t = seg.t0; seg.kind === "flight" && t < seg.t1; t += 0.03) {
      const p = flightPosition(seg, t);
      if (Math.hypot(p[0], p[2]) < depth) continue;
      const { time, ...how } = diveAt(fielder, {
        ground: [at[0], at[2]],
        time: t - origin.t,
        height: 0.3,
      });
      return { by, t: origin.t + time, ...how };
    }
  }
  return null;
};

/** Falls in or gets through, and somebody runs it down. */
const throughForHit = (
  origin: Struck,
  {
    angle,
    land,
    hang,
    pickup,
    after,
    by = null,
  }: {
    angle: number;
    /** Metres to the first bounce, and to where it is picked up. */
    land: number;
    pickup: number;
    hang: number;
    /** Seconds from landing to pickup. */
    after: number;
    /** Who the simulator says ran it down; otherwise the nearest outfielder. */
    by?: DefensivePosition | null;
  },
): BattedPlan => {
  const { ball } = origin;
  // A dive that just misses needs the ball to come down where the simulator saw it.
  const dived = ball?.missedDive && ball.hangTime >= COMES_DOWN ? ball : null;
  const wall = fenceDistance(angle) - 1.2;
  const down = along(angle, Math.min(dived ? dived.distance * 0.3048 : land, wall - 3));
  const landed = Math.hypot(down[0], down[2]);
  const rolls = dived ? Math.max(pickup, landed + 4) : pickup;
  const stop = along(angle, Math.min(rolls, wall), 0.14);
  const t1 = origin.t + (dived ? dived.hangTime : hang);
  const fielder = by ?? nearest([stop[0], stop[2]], OUTFIELD, origin.spots);
  // The ball waits for nobody, but a slower roll gives the fielder a believable run.
  const run = distance(origin.spots[fielder], [stop[0], stop[2]]) / RUN;
  const again =
    dived?.missedDive?.position === fielder
      ? t1 + upAgain("field_layout") + (rolls - landed) / RUN + 1.2
      : 0;
  const t2 = Math.max(t1 + after, origin.t + REACTION + run + 0.7, again);
  const segments: BallSegment[] = [
    flight(origin.t, t1, origin.at, down),
    ...hops(t1, t2, down, stop, 6),
  ];
  return {
    segments,
    fielder,
    fielded: { t: t2, at: stop, motion: "field_ground" },
    beaten: missedDive(origin, segments, { angle, down }),
    clears: null,
    angle,
  };
};

const homer = (
  origin: Struck,
  event: PitchEvent,
  { vary, toward }: { vary: Cosmetic; toward: number | null },
): BattedPlan => {
  const line = event.contact === "line_drive";
  const angle = toward ?? origin.pull * vary.range(-0.35, 0.68);
  const wall = fenceDistance(angle);
  const metres = wall + vary.range(5, line ? 12 : 24);
  const hang = line ? vary.range(4, 4.4) : vary.range(4.7, 5.7);
  const seg = flight(
    origin.t,
    origin.t + hang,
    origin.at,
    intoTheSeats(along(angle, metres, vary.range(2, 6))),
  );
  let clears = seg.t1;
  for (let t = seg.t0; t < seg.t1; t += 0.02) {
    const p = flightPosition(seg, t);
    if (Math.hypot(p[0], p[2]) >= wall && p[1] > FENCE_HEIGHT) {
      clears = t;
      break;
    }
  }
  const under = along(angle, wall - 1);
  // Out of sight among the people or behind the wall: a ball at rest up there hangs in the sky.
  const drop = flight(seg.t1, seg.t1 + 0.55, seg.to, along(angle, metres + 2, -1.5));
  return {
    // Into somebody's hands, or down behind the wall: either way it is gone.
    segments: [seg, drop, { t0: drop.t1, t1: drop.t1 + 0.1, kind: "dead", at: drop.to }],
    fielder: nearest([under[0], under[2]], OUTFIELD, origin.spots),
    fielded: null,
    beaten: null,
    clears,
    angle,
  };
};

/** In the air near an infielder, who can't hold it or can't quite get there. */
const dropsIn = (
  origin: Struck,
  fielder: DefensivePosition,
  { angle, hang, vary }: { angle: number; hang: number; vary: Cosmetic },
): BattedPlan => {
  const depth = fielder === "C" ? 6 : distance(origin.spots[fielder], HOME);
  // At the depth they play, so that they can be under it in time.
  const land = depth + vary.range(-1.5, 1.5);
  return throughForHit(origin, {
    angle,
    land,
    hang,
    pickup: land + vary.range(1.2, 2.4),
    after: 0.9,
    by: fielder,
  });
};

const AIRBORNE = new Set<PitchEvent["contact"]>(["pop_up", "line_drive", "medium_fly", "deep_fly"]);
const GAPS = [-0.44, 0, 0.44] as const;
/** Radians; close enough to the line to look it, with room for the ball to stay fair. */
const WIDEST = 0.75;

export const planBattedBall = (event: PitchEvent, from: Origin, vary: Cosmetic): BattedPlan => {
  const { result, contact } = event;
  const slow = contact === "weak_grounder" || contact === "bunt";
  const ball = battedBallOf(event);
  const origin: Struck = { ...from, ball, result };
  const pullSide: DefensivePosition[] = origin.pull < 0 ? ["SS", "3B"] : ["2B", "1B"];
  const oppoSide: DefensivePosition[] = origin.pull < 0 ? ["2B", "1B"] : ["SS", "3B"];
  const fielder = ball?.fielder?.position ?? null;
  const inOutfield = fielder?.endsWith("F") ?? false;
  const toward = ball ? Math.max(-WIDEST, Math.min(WIDEST, (ball.angle * Math.PI) / 180)) : null;
  const outfieldBy = inOutfield ? fielder : null;
  const inAir = contact !== null && AIRBORNE.has(contact);
  const airTime = Math.max(0.9, Math.min(5, ball?.hangTime ?? 0));
  const anyInfielder = vary.pick([
    ...pullSide,
    ...pullSide,
    ...oppoSide,
    ...(slow ? ["P" as const] : []),
  ]);
  // Dived for on its way through: no pop-up, whatever it was off the bat.
  const pops = inAir && ball?.effort !== "dive";
  const infielder = fielder && !inOutfield ? fielder : anyInfielder;
  const outfielder = fielder ?? vary.pick(OUTFIELD);
  switch (result) {
    case "homerun":
      return homer(origin, event, { vary, toward });
    case "triple":
    case "double": {
      const corner = vary.chance(result === "triple" ? 0.7 : 0.45);
      const side = result === "triple" ? 1 : vary.chance(0.6) ? origin.pull : -origin.pull;
      const angle = toward ?? side * (corner ? vary.range(0.68, WIDEST) : vary.range(0.24, 0.34));
      const ground = slow || contact === "hard_grounder";
      const hang = ground ? 0.5 : contact === "line_drive" ? 2.1 : 3.9;
      const total = result === "triple" ? vary.range(7.9, 8.6) : vary.range(5.8, 6.5);
      const wall = fenceDistance(angle);
      return throughForHit(origin, {
        angle,
        land: ground ? 14 : wall - vary.range(9, 20),
        hang,
        pickup: wall - vary.range(1.4, 5),
        after: total - hang,
        by: outfieldBy,
      });
    }
    case "reached_on_error":
      // An infielder who can't handle it still ends up with the ball, too late.
      if (!inOutfield) {
        return pops && toward !== null
          ? dropsIn(origin, infielder, { angle: toward, hang: airTime, vary })
          : grounder(origin, infielder, { pace: slow ? 14 : 21, toward, vary });
      }
      return throughForHit(origin, {
        angle: toward ?? 0,
        land: vary.range(60, 70),
        hang: 3.6,
        pickup: vary.range(72, 76),
        after: 1.6,
        by: outfieldBy,
      });
    case "single": {
      if (fielder && !inOutfield) {
        return pops && toward !== null
          ? dropsIn(origin, fielder, { angle: toward, hang: airTime, vary })
          : grounder(origin, fielder, { pace: 13, toward, vary });
      }
      if (contact === "bunt")
        return grounder(origin, vary.pick(["3B", "P", "C"]), { pace: 7.5, toward: null, vary });
      if (!fielder && contact === "weak_grounder" && vary.chance(0.55))
        return grounder(origin, vary.pick(["3B", "SS"]), { pace: 13, toward, vary });
      const angle = toward ?? vary.pick(GAPS) + vary.range(-0.07, 0.07);
      if (slow || contact === "hard_grounder") {
        const hang = 0.45;
        const pickup = vary.range(62, 70);
        const after = slow ? 4.2 : 3.2;
        return throughForHit(origin, { angle, land: 12, hang, pickup, after, by: outfieldBy });
      }
      const bloop = contact === "pop_up";
      const land = bloop ? vary.range(48, 54) : vary.range(55, 64);
      const hang = bloop ? 3.3 : contact === "line_drive" ? 1.7 : 3;
      return throughForHit(origin, {
        angle: toward ?? angle + vary.range(-0.12, 0.12),
        land,
        hang,
        pickup: land + vary.range(12, 17),
        after: 1.5,
        by: outfieldBy,
      });
    }
    case "double_play":
      return grounder(origin, fielder ?? vary.pick(["SS", "2B", "3B", "SS", "2B"]), {
        pace: 21,
        toward,
        vary,
      });
    case "sacrifice_bunt":
    case "bunt_out":
      return grounder(origin, vary.pick(["P", "3B", "C", "1B"]), { pace: 8, toward: null, vary });
    case "pop_out": {
      const who = fielder ?? vary.pick(["1B", "2B", "SS", "3B", "C", "2B", "SS"] as const);
      return caught(origin, who, {
        hang: vary.range(4, 5.2),
        difficulty: vary.range(0.15, 0.4),
        vary,
      });
    }
    case "line_out": {
      const infield = fielder ? !inOutfield : vary.chance(0.45);
      const hang = infield ? vary.range(0.95, 1.2) : vary.range(1.9, 2.5);
      const who = infield ? infielder : outfielder;
      return caught(origin, !fielder && who === "P" ? "SS" : who, {
        hang,
        difficulty: vary.range(0.4, 1),
        vary,
      });
    }
    case "fly_out":
    case "sacrifice_fly": {
      const hang = contact === "deep_fly" ? vary.range(4.6, 5.5) : vary.range(3.7, 4.6);
      const roll = vary.next();
      const difficulty =
        roll < 0.55 ? vary.range(0.2, 0.5) : roll < 0.87 ? vary.range(0.62, 0.85) : 1;
      return caught(origin, outfielder, { hang, difficulty: difficulty * 0.9 + 0.05, vary });
    }
    default:
      return grounder(origin, infielder, { pace: slow ? 14 : 21, toward, vary });
  }
};
