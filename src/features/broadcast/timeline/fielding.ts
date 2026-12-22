import type { DefensivePosition, GroundPoint } from "@feat/broadcast/field/geometry";
import {
  BASES,
  DEFENSIVE_POSITIONS,
  distance,
  HOME,
  yawToward,
} from "@feat/broadcast/field/geometry";
import { getMotionInfo, slideSeconds } from "@feat/broadcast/motion";
import type { MotionName } from "@feat/broadcast/motion/types";

import type { BattedPlan } from "./battedBall";
import { upAgain } from "./battedBall";
import { SPRINT } from "./recordedPlay";
import { turnBy } from "./sampling";
import type { ScriptDraft } from "./scriptDraft";

/** 0–2 = first–third, 3 = home. */
export type Bag = 0 | 1 | 2 | 3;
export const bagSpot = (bag: Bag): GroundPoint => (bag === 3 ? HOME : BASES[bag]);

type Offsets = readonly [first: GroundPoint, second: GroundPoint, third: GroundPoint, home: GroundPoint]; // prettier-ignore
const beside =
  (offsets: Offsets) =>
  (bag: Bag): GroundPoint => {
    const [x, z] = bagSpot(bag);
    const [dx, dz] = offsets[bag];
    return [x + dx, z + dz];
  };

/** Where a fielder waits at a bag nobody will be put out at: clear of the turn and of a lead. */
export const offBag = beside([
  [-1.3, -0.4],
  [-0.3, -1.25],
  [-0.3, 1.25],
  [0.95, -0.85],
]);

/** Where a fielder takes a throw to retire someone: a foot at the bag, out of the runner's lane. */
export const inFrontOf = beside([
  [-0.52, -0.42],
  [-0.4, 0.52],
  [0.45, 0.52],
  [0.5, -0.65],
]);

/** The side of the bag a runner goes for, away from the fielder's foot. */
export const outerEdge = beside([
  [0.06, 0.06],
  [0.14, -0.14],
  [-0.06, -0.06],
  [-0.12, 0.12],
]);

/** Seconds after contact at which fielders set off. */
export const REACT = 0.28;
/** Seconds after contact at which whoever covers a bag sets off for it. */
export const COVERS_AFTER = REACT + 0.1;

/** Who takes throws at a bag while `busy` is fielding the ball, and `down` lies in the grass. */
export const coverFor = (
  bag: Bag,
  busy: DefensivePosition,
  down?: DefensivePosition,
): DefensivePosition => {
  const first = usualCover(bag, busy);
  if (first !== down) return first;
  // Whoever comes when both of them are busy: the other middle infielder, or the pitcher.
  if (bag === 1) return first === "SS" ? "2B" : "SS";
  return bag === 2 && busy !== "SS" ? "SS" : "P";
};

const usualCover = (bag: Bag, busy: DefensivePosition): DefensivePosition => {
  if (bag === 0) return busy === "1B" ? "P" : "1B";
  if (bag === 1) return ["SS", "3B", "LF", "P", "C"].includes(busy) ? "2B" : "SS";
  if (bag === 2) return busy === "3B" ? "SS" : "3B";
  return busy === "C" ? "P" : "C";
};

const LOW = new Set<MotionName>(["field_ground", "field_backhand"]);
/** Farther off the line to the ball than this, someone steps aside or turns and runs, radians. */
const ASIDE = 0.6;
/** Metres people cover in side steps; for more they turn and run. */
const SLIDES = 2.4;
/** Dives, which someone goes into at a run. */
const DIVES = new Set<MotionName>(["field_dive", "field_layout"]);
/** Seconds an outfielder who took a fly at a run needs to come to a stand. */
const PULLS_UP = 1;

/** Fielder breaks on contact, gets there on time and secures the ball with the right motion. */
const pursue = (
  draft: ScriptDraft,
  who: DefensivePosition,
  { t0, t, at, motion, yaw: facing, target }: { t0: number } & NonNullable<BattedPlan["fielded"]>,
): void => {
  const actor = draft.get(who);
  const from = actor.setsOffFrom(t0).at;
  const ground: GroundPoint = [at[0], at[2]];
  const info = getMotionInfo(motion);
  const lead = info.markers.catch ?? info.duration / 2;
  const traveling = motion === "field_catch_run";
  // A catcher comes out after a ball in front of the plate with the field ahead of them.
  const layout = motion === "field_layout";
  const onward = traveling || layout || (who === "C" && LOW.has(motion));
  const yaw = facing ?? (onward ? yawToward(from, ground) : yawToward(ground, HOME));
  const spot = actor.spotFor(motion, "catch", at, yaw, target);
  let running = false;
  if (motion === "field_catch_run") {
    actor.go({ t0, t1: t, via: [spot], carry: true, gait: "run" });
    actor.coast(t, PULLS_UP);
  } else {
    const t1 = Math.max(t0 + 0.1, t - lead);
    // On a bullet there is no time for a step: the reach alone has to do it.
    const wanted = distance(from, spot);
    const k = Math.min(
      1,
      Math.max(0, (t1 - t0 - 0.2) * (layout || facing !== undefined ? SPRINT : 6.4)) /
        Math.max(0.01, wanted),
    );
    const reachable: GroundPoint = [
      from[0] + (spot[0] - from[0]) * k,
      from[1] + (spot[1] - from[1]) * k,
    ];
    const metres = distance(from, reachable);
    const aside = Math.abs(turnBy(0, yawToward(from, reachable) - yaw, 1));
    const sideways = LOW.has(motion) && aside > ASIDE && aside < Math.PI - ASIDE;
    const seconds = slideSeconds(metres);
    // A pitcher is still coming out of the delivery, with no stance to side-step from.
    const settled = actor.track.role !== "P";
    if (settled && sideways && metres > 0.15 && metres < SLIDES && seconds < t1 - t0 + 0.12) {
      actor.shuffle({ t0, t1: Math.min(t1, t0 + seconds), to: reachable, yaw });
    } else {
      running = sideways && metres > 0.5 && motion === "field_backhand";
      actor.go({
        t0,
        t1,
        via: [reachable],
        yaw,
        turnIn: sideways ? 0.24 : undefined,
        square: running,
        watch: LOW.has(motion) ? HOME : undefined,
        gait: sideways || layout ? "run" : undefined,
        carry: running || DIVES.has(motion),
      });
      // Arrive already facing the ball rather than turning after stopping.
      if (!running) actor.settleFacing(t1, yaw, sideways ? 0.3 : undefined);
    }
  }
  actor.sync({
    motion,
    marker: "catch",
    at: t,
    running,
    target,
    then: traveling ? "jog" : undefined,
  });
  if (traveling) actor.loop("stand", t + PULLS_UP);
  actor.reach("glove", t, at, 0.25);
};

/** Metres by which a dive comes up short. */
const SHORT_BY = 0.9;

/** The ball in play and the players going after it. Returns when someone has it. */
export const fieldBall = (
  draft: ScriptDraft,
  plan: BattedPlan,
  contactAt: number,
): number | null => {
  draft.fly(...plan.segments);
  const t0 = contactAt + REACT;
  let goesAt = t0;
  if (plan.beaten) {
    const { by, t, at, motion, target } = plan.beaten;
    const actor = draft.get(by);
    const from = actor.setsOffFrom(t0).at;
    const yaw = motion === "field_layout" ? yawToward(from, [at[0], at[2]]) : yawToward(from, HOME);
    const starts = t - (getMotionInfo(motion).markers.catch ?? 0.5);
    const spot = actor.spotFor(motion, "catch", at, yaw, target);
    // Lays out toward the ball and comes up short: stop well before the line of the ball.
    const metres = distance(from, spot);
    const k = 1 - Math.min(0.28, SHORT_BY / Math.max(0.01, metres));
    const short: GroundPoint = [
      from[0] + (spot[0] - from[0]) * k,
      from[1] + (spot[1] - from[1]) * k,
    ];
    if (starts > t0) {
      actor.go({ t0, t1: starts, via: [short], carry: true });
      actor.settleFacing(starts, yaw, 0.3);
      actor.sync({ motion, marker: "catch", at: t, target });
      if (by === plan.fielder) goesAt = t + upAgain(motion);
    }
  }
  if (plan.fielded) {
    pursue(draft, plan.fielder, { t0: goesAt, ...plan.fielded });
    draft.hold(plan.fielded.t, plan.fielder, "glove");
    draft.sound(plan.fielded.t, "glove_catch", plan.fielded.at, 0.75);
    return plan.fielded.t;
  }
  // Home run: drift back to the wall and look up.
  const last = plan.segments[0];
  if (last.kind === "flight" && plan.clears) {
    const actor = draft.get(plan.fielder);
    const from = actor.setsOffFrom(t0).at;
    const metres = Math.hypot(last.to[0], last.to[2]);
    const wall: GroundPoint = [
      last.to[0] * ((metres - 12) / metres) * 0.97,
      last.to[2] * ((metres - 12) / metres) * 0.97,
    ];
    const span = Math.min(plan.clears - t0, distance(from, wall) / 5.6 + 0.4);
    const k = Math.min(1, ((span - 0.4) * 5.6) / Math.max(1, distance(from, wall)));
    const spot: GroundPoint = [
      from[0] + (wall[0] - from[0]) * k,
      from[1] + (wall[1] - from[1]) * k,
    ];
    actor.go({ t0, t1: t0 + span, via: [spot], yaw: yawToward(wall, [last.to[0], last.to[2]]) });
  }
  return null;
};

/** Everyone without the ball still moves with the play. */
export const supportPlay = (
  draft: ScriptDraft,
  { plan, contactAt, bags }: { plan: BattedPlan; contactAt: number; bags: Bag[] },
): void => {
  const busy = new Set<DefensivePosition>([plan.fielder]);
  if (plan.beaten) busy.add(plan.beaten.by);
  for (const bag of new Set<Bag>([0, 1, 2, ...bags])) {
    const who = coverFor(bag, plan.fielder, plan.beaten?.by);
    if (busy.has(who)) continue;
    busy.add(who);
    const actor = draft.get(who);
    const t0 = contactAt + COVERS_AFTER;
    const spot = offBag(bag);
    const metres = distance(actor.setsOffFrom(t0).at, spot);
    if (metres < 0.4) continue;
    const from = plan.fielded ? plan.fielded.at : ([0, 0, -60] as const);
    actor.go({
      t0,
      t1: t0 + metres / 5.6 + 0.5,
      via: [spot],
      yaw: yawToward(spot, [from[0], from[2]]),
      then: "field_ready",
    });
  }
  const target: GroundPoint = plan.fielded
    ? [plan.fielded.at[0], plan.fielded.at[2]]
    : [Math.sin(plan.angle) * 90, -Math.cos(plan.angle) * 90];
  for (const who of DEFENSIVE_POSITIONS) {
    if (busy.has(who) || who === "C") continue;
    const actor = draft.get(who);
    const t0 = contactAt + REACT + 0.25;
    const from = actor.setsOffFrom(t0).at;
    const metres = distance(from, target);
    const outfield = who.endsWith("F");
    // Outfielders back up the play; infielders and the pitcher drift that way.
    const travel = Math.min(outfield ? 16 : 5, Math.max(0, metres - 8));
    if (travel < 0.8) continue;
    const k = travel / metres;
    const spot: GroundPoint = [
      from[0] + (target[0] - from[0]) * k,
      from[1] + (target[1] - from[1]) * k,
    ];
    actor.go({ t0, t1: t0 + travel / (outfield ? 5 : 3) + 0.6, via: [spot] });
  }
};

/** Whether a catch leaves someone lying on the grass, or still up against the wall in the air. */
const goesDown = (motion: MotionName): boolean => DIVES.has(motion) || motion === "field_wall_leap";

/** Earliest a fielder with the ball can take a step with it. */
export const stepsAfter = (caughtAt: number, motion: MotionName): number => {
  const { duration, markers } = getMotionInfo(motion);
  return caughtAt + (goesDown(motion) ? (duration - (markers.catch ?? 0)) * 0.9 : 0.45);
};

/** Earliest a fielder can get rid of the ball after securing it. */
export const quickestRelease = (caughtAt: number, motion: MotionName): number => {
  const field = getMotionInfo(motion);
  const after = field.duration - (field.markers.catch ?? 0);
  // Someone lying on the grass has to get up first,
  // and an outfielder who took it at a full run needs a few steps to pull up.
  const pullingUp = motion === "field_catch_run" ? 0.55 : 0;
  const recover = goesDown(motion) ? after * 0.9 : Math.min(0.75, after * 0.55) + pullingUp;
  return caughtAt + recover + (getMotionInfo("field_throw").markers.release ?? 0.5) * 0.8;
};
