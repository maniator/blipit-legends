import type { DefensivePosition, GroundPoint } from "@feat/broadcast/field/geometry";
import { DEFENSIVE_POSITIONS, distance, yawToward } from "@feat/broadcast/field/geometry";
import { getMotionInfo } from "@feat/broadcast/motion";
import type { PitchEvent, RunnerMove } from "@feat/gameplay/context/playEvents";

import type { ActorDraft } from "./actorDraft";
import { throwTime } from "./ballistics";
import { besideBag, bluff, headIn, naturalArrival, runBases, settleOnBag } from "./baserunning";
import type { BattedPlan } from "./battedBall";
import { directionOf, planBattedBall } from "./battedBall";
import type { Cosmetic } from "./cosmetic";
import type { Bag } from "./fielding";
import {
  bagSpot,
  coverFor,
  fieldBall,
  inFrontOf,
  offBag,
  quickestRelease,
  supportPlay,
} from "./fielding";
import type { Delivery } from "./pitchSequence";
import { callIt } from "./pitchSequence";
import type { ScriptDraft } from "./scriptDraft";
import { squaredBetween } from "./scriptDraft";
import type { ActorRole } from "./types";

const roleOf = (move: RunnerMove): ActorRole =>
  move.from === "batter" ? "batter" : `runner_${(move.from + 1) as 1 | 2 | 3}`;
const bagOf = (to: RunnerMove["to"]): Bag => (to === "home" ? 3 : (to as Bag));
const umpireAt = (bag: Bag): "ump_plate" | "ump_first" | "ump_third" =>
  bag === 3 ? "ump_plate" : bag === 0 ? "ump_first" : "ump_third";

const CAUGHT = new Set(["fly_out", "line_out", "pop_out", "sacrifice_fly"]);

interface Outcome {
  /** The last thing that decides the play. */
  settledAt: number;
}

interface PlayContext {
  draft: ScriptDraft;
  event: PitchEvent;
  plan: BattedPlan;
  contactAt: number;
  vary: Cosmetic;
}

/** Speed at the end of the first strides from the plate, m/s. */
const OUT_OF_BOX = 7;

/** Drops the bat and gets out of the box. */
const leaveBox = ({ draft, event, contactAt }: PlayContext): number => {
  const batter = draft.get("batter");
  const t = contactAt + 0.35;
  const end = batter.play(event.contact === "bunt" ? "bat_bunt_run" : "bat_drop_run", t, "run");
  batter.track.equipment.batUntil = t + 0.3;
  draft.sound(t + 0.75, "bat_drop", [0.8, 0, 0.3], 0.35);
  return end;
};

/** Metres from the middle of a bag to where a foot drags across its edge. */
const BAG_EDGE = 0.17;
const edgeOf = (bag: Bag): GroundPoint => {
  const [middle, front] = [bagSpot(bag), inFrontOf(bag)];
  const out = BAG_EDGE / distance(middle, front);
  const at = (n: 0 | 1): number => middle[n] + (front[n] - middle[n]) * out;
  return [at(0), at(1)];
};
/** Whose bag it is. Anybody else with the ball close by tosses it to whoever covers. */
const AT_HOME: Record<Bag, readonly DefensivePosition[]> = {
  0: ["1B"],
  1: ["SS", "2B"],
  2: ["3B"],
  3: ["C"],
};

/** Metres from the bag where a teammate pulls up when the fielder takes it there alone. */
const STANDS_BACK = 3;

/** Where the back foot of a double-play turn comes down on the bag. */
const pivotSpot = (
  actor: ActorDraft,
  { bag, from, onward }: { bag: Bag; from: GroundPoint; onward: GroundPoint },
): GroundPoint => {
  const middle = bagSpot(bag);
  const [x, z] = edgeOf(bag);
  const { yaw } = squaredBetween(yawToward(middle, from), yawToward(middle, onward));
  return actor.spotFor("field_pivot", "touch", [x, 0, z], yaw);
};

/** Fielders retire runners on the bases, one throw after another. */
const throwOutRunners = (ctx: PlayContext, caughtAt: number): Outcome => {
  const { draft, event, plan, contactAt } = ctx;
  const outs = event.moves
    .filter((m) => m.to === "out" && m.outAt !== undefined)
    .sort((a, b) => (b.outAt ?? 0) - (a.outAt ?? 0));
  let holder: DefensivePosition = plan.fielder;
  let ready = quickestRelease(caughtAt, plan.fielded?.motion ?? "field_ground");
  let settledAt = caughtAt;
  outs.forEach((move, i) => {
    const bag = move.outAt as Bag;
    const more = i < outs.length - 1;
    const cover = coverFor(bag, plan.fielder);
    const from = draft.get(holder).where(ready).at;
    const onward = more ? bagSpot(outs[i + 1].outAt as Bag) : undefined;
    const spot = onward ? pivotSpot(draft.get(cover), { bag, from, onward }) : inFrontOf(bag);
    const metres = distance(from, spot);
    let arrive: number;
    const near = metres < 7 && i === 0 && !more;
    const unassisted = near && AT_HOME[bag].includes(holder);
    if (unassisted) {
      // Close enough to take it to their own bag unassisted.
      const step = edgeOf(bag);
      arrive = caughtAt + distance(from, step) / 4.6 + 0.7;
      const actor = draft.get(holder);
      actor.go({ t0: caughtAt + 0.45, t1: arrive, via: [step] });
      // Off it again, out of the way of whoever comes through.
      actor.go({ t0: arrive + 0.05, t1: arrive + 0.6, via: [spot] });
      // Whoever came to cover sees it is not needed and leaves them the room.
      const helper = draft.get(cover);
      // Just before they would have set off for the bag, so that run is replaced as a whole.
      const breaks = contactAt + 0.35;
      const start = helper.where(breaks).at;
      const far = distance(start, spot);
      const k = Math.max(0, 1 - STANDS_BACK / far);
      const stop: GroundPoint = [
        start[0] + (spot[0] - start[0]) * k,
        start[1] + (spot[1] - start[1]) * k,
      ];
      const t1 = breaks + k * (far / 5.6 + 0.5);
      helper.go({ t0: breaks, t1, via: [stop], yaw: yawToward(stop, step), then: "field_ready" });
    } else {
      const inbound = draft.get(cover);
      const breaks = contactAt + 0.35;
      const reachable = breaks + 1.1 + distance(inbound.where(breaks).at, spot) / 5.6;
      const release = Math.max(ready, reachable - throwTime(metres));
      arrive = release + throwTime(metres);
      const pinned = arrive - 0.8;
      if (distance(inbound.where(pinned).at, spot) > 0.3)
        inbound.go({ t0: breaks, t1: pinned, via: [spot], then: "field_ready" });
      const catchMotion = more
        ? "field_pivot"
        : bag === 0
          ? "field_stretch_first"
          : "field_catch_high";
      const throwMotion = i > 0 ? null : near ? "field_toss" : "field_throw";
      draft.throwTo({ from: holder, to: cover, release, arrive, throwMotion, catchMotion, onward });
      holder = cover;
      if (more) {
        const pivot = getMotionInfo("field_pivot").markers;
        ready = arrive + ((pivot.release ?? 0.75) - (pivot.catch ?? 0.3));
      }
    }
    // Nobody runs into a fielder who is still on the bag with the ball.
    const margin = unassisted ? 0.6 : 0.22;
    const beaten = Math.max(naturalArrival(move.from, bag, contactAt), arrive + margin);
    runTo(ctx, move, { bag, arrive: beaten, finish: bag === 0 ? "through" : "slide" });
    callIt(draft, umpireAt(bag), arrive + 0.45, "out");
    settledAt = Math.max(settledAt, arrive + 0.4);
    headIn(draft, roleOf(move), { t: beaten + 2, team: event.battingTeam });
  });
  return { settledAt };
};

const runTo = (
  ctx: PlayContext,
  move: RunnerMove,
  {
    bag,
    arrive,
    finish,
  }: { bag: Bag; arrive: number; finish: "through" | "slide" | "stop" | "round" },
): void => {
  const batter = move.from === "batter";
  runBases(ctx.draft, roleOf(move), {
    from: move.from,
    to: bag,
    start: batter ? leaveBox(ctx) : ctx.contactAt + 0.22,
    arrive,
    finish,
    speed: batter ? OUT_OF_BOX : undefined,
  });
};

/** Slide when it is close; run through first on an infield ball; otherwise turn and look. */
const finishFor = (
  { bag }: { bag: Bag },
  { close, plan }: { close: boolean; plan: BattedPlan },
): "through" | "slide" | "stop" | "round" => {
  if (bag === 0) return plan.fielder.endsWith("F") ? "round" : "through";
  if (close) return "slide";
  return bag === 3 ? "stop" : "round";
};

/** Safe runners move up; a late throw makes the last one close when the ball is near. */
const advanceSafely = (ctx: PlayContext, caughtAt: number, freeAt: number | null): Outcome => {
  const { draft, event, plan, contactAt, vary } = ctx;
  const { battingTeam: team } = event;
  const tagUp = CAUGHT.has(event.result ?? "");
  const start = tagUp ? caughtAt + 0.15 : contactAt;
  let settledAt = contactAt;
  const safe = event.moves
    .filter((m) => m.to !== "out")
    .map((move) => {
      const bag = bagOf(move.to);
      const from: Bag | "batter" = move.from;
      return { move, bag, from, arrive: naturalArrival(from, bag, start), stays: from === bag };
    });
  const moving = safe.filter((s) => !s.stays);
  // The throw goes after the lead runner it could plausibly get.
  const target = moving
    .filter((s) => s.arrive > (freeAt ?? 0) - 1)
    .sort((a, b) => b.bag - a.bag)[0];
  let close: typeof target | undefined;
  // An infielder with nobody to throw out just holds the ball.
  if (freeAt !== null && plan.fielded && (target || plan.fielder.endsWith("F"))) {
    const bag: Bag = target?.bag ?? 1;
    const cover = coverFor(bag, plan.fielder);
    const from = draft.get(plan.fielder).where(freeAt).at;
    const flightTime = throwTime(distance(from, bagSpot(bag)));
    const late = target ? target.arrive + vary.range(0.18, 0.7) : 0;
    const pin = draft.get(cover);
    const breaks = contactAt + 0.35;
    const covered = breaks + 1.1 + distance(pin.where(breaks).at, bagSpot(bag)) / 5.6;
    const release = Math.max(freeAt, late - flightTime, covered - flightTime);
    const arrive = release + flightTime;
    if (cover !== plan.fielder) {
      const contested = target !== undefined && arrive - target.arrive < 0.9;
      const post = contested ? inFrontOf(bag) : offBag(bag);
      if (distance(pin.where(arrive - 0.8).at, post) > 0.4)
        pin.go({ t0: breaks, t1: arrive - 0.8, via: [post] });
      draft.throwTo({ from: plan.fielder, to: cover, release, arrive });
      if (contested) close = target;
    }
  }
  for (const runner of safe) {
    const role = roleOf(runner.move);
    if (runner.stays) {
      bluff(draft, role, runner.bag, contactAt);
      continue;
    }
    if (tagUp) {
      const actor = draft.get(role);
      const spot = besideBag(runner.from as Bag);
      actor.go({ t0: contactAt + 0.3, t1: contactAt + 1.8, via: [spot], yaw: actor.where(0).yaw });
      runBases(draft, role, {
        from: runner.from,
        to: runner.bag,
        start,
        arrive: runner.arrive,
        finish: finishFor(runner, { close: runner === close, plan }),
      });
    } else {
      const finish = finishFor(runner, { close: runner === close, plan });
      runTo(ctx, runner.move, { bag: runner.bag, arrive: runner.arrive, finish });
    }
    if (
      runner === close ||
      (runner.bag === 0 &&
        freeAt !== null &&
        plan.fielder.length < 3 &&
        !plan.fielder.endsWith("F"))
    )
      callIt(draft, umpireAt(runner.bag), runner.arrive + 0.5, "safe");
    settledAt = Math.max(settledAt, runner.arrive + 0.15);
    if (runner.bag === 3) headIn(draft, role, { t: runner.arrive + 1.6, team, jog: true });
    else settleOnBag(draft, role, runner.bag, runner.arrive + 2.1);
  }
  return { settledAt };
};

const TROT = 5.1;
/** At high speed the picture leaves the trot this long after the ball is gone. */
const QUICK_TROT = 7;

/** Everybody scores at a trot, in order, and is met at the plate. */
const roundTheBases = (ctx: PlayContext): number => {
  const { draft, event, contactAt } = ctx;
  let last = contactAt;
  event.moves.forEach((move, i) => {
    const role = roleOf(move);
    const batter = move.from === "batter";
    const legs = batter ? 4 : 3 - (move.from as number);
    const start = batter ? leaveBox(ctx) : contactAt + 1.2;
    const arrive = start + (legs * 27.4) / TROT + 0.6;
    const actor = draft.get(role);
    runBases(draft, role, {
      from: move.from,
      to: 3,
      start,
      arrive,
      finish: "stop",
      speed: batter ? OUT_OF_BOX : undefined,
    });
    last = Math.max(last, arrive);
    const wait: GroundPoint = [2 + i * 0.9, 1.6 + i * 0.4];
    if (batter) {
      const end = actor.play("celebrate", arrive + 0.1);
      headIn(draft, role, { t: end, team: event.battingTeam, jog: true });
    } else {
      actor.go({ t0: arrive + 0.2, t1: arrive + 1.8, via: [wait], yaw: yawToward(wait, [0, 0]) });
    }
  });
  for (const move of event.moves) {
    if (move.from === "batter") continue;
    const end = draft.get(roleOf(move)).play("high_five", last + 0.4);
    headIn(draft, roleOf(move), { t: end, team: event.battingTeam, jog: true });
  }
  return last;
};

/** How a swing finishes: -1 for a ball on the ground, 1 for one in the air. */
export const LOFT: Partial<Record<NonNullable<PitchEvent["contact"]>, number>> = {
  weak_grounder: -1,
  hard_grounder: -0.5,
  medium_fly: 0.5,
  deep_fly: 1,
  pop_up: 1,
};

/** Everything from contact to the ball being dead. Returns when the action is over. */
export const playBall = (
  draft: ScriptDraft,
  event: PitchEvent,
  { delivery, vary, hurried }: { delivery: Delivery; vary: Cosmetic; hurried: boolean },
): number => {
  const contactAt = delivery.cross;
  const spots = Object.fromEntries(
    DEFENSIVE_POSITIONS.map((p) => [p, draft.get(p).where(contactAt).at]),
  ) as Record<DefensivePosition, GroundPoint>;
  const throws = Object.fromEntries(
    DEFENSIVE_POSITIONS.map((p) => [p, draft.get(p).track.throws]),
  ) as Record<DefensivePosition, "L" | "R">;
  const pull = draft.get("batter").where(contactAt).at[0] < 0 ? -1 : 1;
  const plan = planBattedBall(
    event,
    { t: contactAt, at: delivery.crossing, spots, throws, pull },
    vary,
  );
  draft.get("batter").aimSwing(contactAt, {
    pull: (plan.angle * pull) / (Math.PI / 5),
    loft: LOFT[event.contact ?? "bunt"] ?? 0,
  });
  draft.hit = { toward: directionOf(plan.angle), fielder: plan.fielder };
  const ctx: PlayContext = { draft, event, plan, contactAt, vary };

  const weak = event.contact === "weak_grounder" || event.contact === "pop_up";
  const sound = event.contact === "bunt" ? "bat_bunt" : weak ? "bat_weak" : "bat_solid";
  draft.sound(contactAt, sound, delivery.crossing, 1);

  const caughtAt = fieldBall(draft, plan, contactAt);
  if (caughtAt === null) {
    draft.revealAt = plan.clears ?? contactAt + 4;
    draft.highlight = [Math.max(0, delivery.release - 1), draft.revealAt + 1.5];
    const home = roundTheBases(ctx);
    return hurried ? Math.min(home, draft.revealAt + QUICK_TROT) : home;
  }

  const bags = event.moves.flatMap((m): Bag[] =>
    m.to === "out"
      ? m.outAt === undefined
        ? []
        : [m.outAt]
      : m.to === m.from
        ? []
        : [bagOf(m.to)],
  );
  supportPlay(draft, { plan, contactAt, bags });

  if (CAUGHT.has(event.result ?? "") || (event.result === "bunt_out" && !bags.length)) {
    const start = leaveBox(ctx);
    const batter = draft.get("batter");
    const stop = Math.max(caughtAt + 0.5, start + 0.6);
    const toFirst = bagSpot(0);
    const origin = batter.where(start).at;
    const k = Math.min(0.85, ((stop - start) * 4.4) / distance(origin, toFirst));
    batter.go({
      t0: start,
      t1: stop,
      from: OUT_OF_BOX,
      via: [[origin[0] + (toFirst[0] - origin[0]) * k, origin[1] + (toFirst[1] - origin[1]) * k]],
    });
    headIn(draft, "batter", { t: stop + 0.4, team: event.battingTeam });
    callIt(draft, plan.fielder.endsWith("F") ? "ump_third" : "ump_first", caughtAt + 0.5, "out");
  }
  const outs = throwOutRunners(ctx, caughtAt);
  const retired = event.moves.some((m) => m.to === "out" && m.outAt !== undefined);
  const freeAt = retired ? null : quickestRelease(caughtAt, plan.fielded!.motion) + 0.2;
  const safe = advanceSafely(ctx, caughtAt, freeAt);
  draft.revealAt = Math.max(outs.settledAt, safe.settledAt, event.outs > 0 ? caughtAt + 0.15 : 0);
  draft.highlight = [Math.max(0, delivery.release - 1), draft.revealAt + 1.2];
  // Not over while the ball is still on its way to somebody.
  const lastCatch = Math.max(...draft.ball.map((b) => (b.kind === "flight" ? b.t1 : 0)));
  return Math.max(draft.revealAt + 1, caughtAt + 1.2, lastCatch + 0.3);
};
