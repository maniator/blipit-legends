import type { DefensivePosition, GroundPoint } from "@blipit/scene3d/field/geometry";
import { DEFENSIVE_POSITIONS, distance, yawToward } from "@blipit/scene3d/field/geometry";
import { getMotionInfo } from "@blipit/scene3d/motion";
import type { MotionName } from "@blipit/scene3d/motion/types";
import { throwTime } from "@blipit/scene3d/timeline/ballistics";
import type { Cosmetic } from "@blipit/scene3d/timeline/cosmetic";
import type { ActorRole, Pacing } from "@blipit/scene3d/timeline/types";
import type { PitchEvent, RunnerMove } from "@feat/gameplay/context/playEvents";

import type { ActorDraft } from "./actorDraft";
import type { Finish, Run } from "./baserunning";
import {
  besideBag,
  bluff,
  headIn,
  naturalArrival,
  runBases,
  SCORED,
  settleOnBag,
  slidesAgainst,
  slideVariety,
} from "./baserunning";
import type { BattedPlan } from "./battedBall";
import { directionOf, planBattedBall } from "./battedBall";
import { callAtBag, callCatch, callFair } from "./calls";
import { celebrateHomeRun } from "./celebration";
import type { Bag } from "./fielding";
import {
  bagSpot,
  breaksFor,
  coverFor,
  fieldBall,
  inFrontOf,
  offBag,
  quickestRelease,
  REACT,
  secondsToCover,
  supportPlay,
} from "./fielding";
import { keepApart } from "./keepApart";
import type { Delivery } from "./pitchSequence";
import type { ScriptDraft } from "./scriptDraft";
import { squaredBetween } from "./scriptDraft";
import type { Stage } from "./stage";

type Shown = Exclude<Pacing, "instant">;

const roleOf = (move: RunnerMove): ActorRole =>
  move.from === "batter" ? "batter" : `runner_${(move.from + 1) as 1 | 2 | 3}`;
const bagOf = (to: RunnerMove["to"]): Bag => (to === "home" ? 3 : (to as Bag));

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
  stage: Stage | null;
  pacing: Shown;
}

/** Seconds after contact that the umpires know where the play will be. */
const MOVES_IN = 0.5;

/** Seconds between ball and runner within which an umpire waits to see both arrive. */
const CLOSE = 1.1;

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

/** Seconds in which somebody covering a bag comes round on it to face the throw. */
const COMES_ROUND = 0.7;

/**
 * To the bag first, then round to whoever throws, and only then out toward the ball. The same
 * whether the runner will be out or safe, so the wait gives nothing away.
 */
const takeBag = (
  actor: ActorDraft,
  { t0, arrive, spot, yaw, then }: { t0: number; arrive: number; spot: GroundPoint; yaw: number; then: MotionName }, // prettier-ignore
): void => {
  const pinned = arrive - 0.8;
  if (distance(actor.where(pinned).at, spot) <= 0.3) return;
  const t1 = Math.min(pinned, t0 + secondsToCover(distance(actor.setsOffFrom(t0).at, spot)));
  actor.go({ t0, t1, via: [spot], then });
  // With the ball nearly there they come round in the last strides instead.
  if (pinned - t1 < COMES_ROUND / 2) actor.settleFacing(t1, yaw);
  else actor.face(t1, yaw, COMES_ROUND);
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
      const breaks = contactAt + breaksFor(bag, cover);
      const start = helper.setsOffFrom(breaks).at;
      const far = distance(start, spot);
      const k = Math.max(0, 1 - STANDS_BACK / far);
      const stop: GroundPoint = [
        start[0] + (spot[0] - start[0]) * k,
        start[1] + (spot[1] - start[1]) * k,
      ];
      const t1 = breaks + k * secondsToCover(far);
      helper.go({ t0: breaks, t1, via: [stop], yaw: yawToward(stop, step), then: "field_ready" });
    } else {
      const inbound = draft.get(cover);
      const breaks = contactAt + breaksFor(bag, cover);
      const reachable =
        breaks + 0.6 + secondsToCover(distance(inbound.setsOffFrom(breaks).at, spot));
      const release = Math.max(ready, reachable - throwTime(metres));
      arrive = release + throwTime(metres);
      const toThrow = yawToward(spot, from);
      const yaw = onward ? squaredBetween(toThrow, yawToward(spot, onward)).yaw : toThrow;
      const then = bag === 0 && !more ? "field_target" : "field_ready";
      takeBag(inbound, { t0: breaks, arrive, spot, yaw, then });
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
    // Umpires let the runner get there before they call it, unless the ball wins by a mile.
    const close = !more && beaten - arrive < CLOSE;
    const calledAt = close ? Math.max(beaten + 0.25, arrive + 0.75) : arrive + (more ? 0.5 : 0.75);
    callAtBag(draft, bag, {
      t: calledAt,
      call: "out",
      from: contactAt + MOVES_IN,
      beaten,
      more,
    });
    settledAt = Math.max(settledAt, calledAt);
    headIn(draft, roleOf(move), { t: beaten + 2, team: event.battingTeam });
  });
  return { settledAt };
};

/** The same for runners who will be safe and who will be out, so a slide gives nothing away. */
const slideFor = ({ event }: PlayContext, { from }: RunnerMove, to: Bag): Run["slide"] => ({
  // Once the ball is caught nobody is forced anywhere.
  against: CAUGHT.has(event.result ?? "")
    ? "throw"
    : slidesAgainst({ from, to }, event.before.baseLayout),
  vary: slideVariety(event, from),
});

const runTo = (
  ctx: PlayContext,
  move: RunnerMove,
  { bag, arrive, finish }: Pick<Run, "arrive" | "finish"> & { bag: Bag },
): void => {
  const batter = move.from === "batter";
  runBases(ctx.draft, roleOf(move), {
    from: move.from,
    to: bag,
    start: batter ? leaveBox(ctx) : ctx.contactAt + 0.22,
    arrive,
    finish,
    slide: slideFor(ctx, move, bag),
    speed: batter ? OUT_OF_BOX : undefined,
  });
};

/** Slide when it is close; run through first on an infield ball; otherwise turn and look. */
const finishFor = (
  { bag }: { bag: Bag },
  { close, plan }: { close: boolean; plan: BattedPlan },
): Finish => {
  if (bag === 0) return plan.fielder.endsWith("F") ? "round" : "through";
  if (close) return "slide";
  return bag === 3 ? "score" : "round";
};

/** The run that ends the game in the home half, or null if none does. */
const winningRun = (
  { endsGame, battingTeam: team, before }: PitchEvent,
  moving: readonly { bag: Bag; arrive: number; move: RunnerMove }[],
): { arrive: number; move: RunnerMove } | null => {
  const needed = before.score[1 - team] - before.score[team] + 1;
  const scoring = moving.filter(({ bag }) => bag === 3);
  if (!endsGame || needed < 1) return null;
  return scoring.sort((a, b) => a.arrive - b.arrive)[needed - 1] ?? null;
};

/** Between catcher and umpire, for whoever slid home and has to get to the first-base side. */
const PAST_PLATE: GroundPoint = [0.9, 0.3];

/** Safe runners move up; a late throw makes the last one close when the ball is near. */
const advanceSafely = (
  ctx: PlayContext,
  caughtAt: number,
  freeAt: number | null,
): Outcome & { wonAt: number | null } => {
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
  const won = winningRun(event, moving);
  const wonAt = won?.arrive ?? null;
  if (won) draft.wonBy = roleOf(won.move);
  // The throw goes after the lead runner it could plausibly get.
  const target = moving
    .filter((s) => s.arrive > (freeAt ?? 0) - 1 && (wonAt === null || s.bag === 3))
    .sort((a, b) => b.bag - a.bag)[0];
  let close: typeof target | undefined;
  let thrown = 0;
  // An infielder with nobody to throw out just holds the ball.
  if (
    freeAt !== null &&
    plan.fielded &&
    (target || (plan.fielder.endsWith("F") && wonAt === null))
  ) {
    const bag: Bag = target?.bag ?? 1;
    const cover = coverFor(bag, plan.fielder);
    const from = draft.get(plan.fielder).where(freeAt).at;
    const flightTime = throwTime(distance(from, bagSpot(bag)));
    const late = target ? target.arrive + vary.range(0.18, 0.7) : 0;
    const pin = draft.get(cover);
    const breaks = contactAt + breaksFor(bag, cover);
    const covered =
      breaks + 0.6 + secondsToCover(distance(pin.setsOffFrom(breaks).at, bagSpot(bag)));
    const release = Math.max(freeAt, late - flightTime, covered - flightTime);
    const arrive = release + flightTime;
    if (cover !== plan.fielder) {
      const contested = target !== undefined && arrive - target.arrive < 0.9;
      const stretches = bag === 0 && !plan.fielder.endsWith("F");
      const spot = contested || stretches ? inFrontOf(bag) : offBag(bag);
      const then = stretches ? "field_target" : "field_ready";
      takeBag(pin, { t0: breaks, arrive, spot, yaw: yawToward(spot, from), then });
      const catchMotion = stretches ? "field_stretch_first" : undefined;
      draft.throwTo({ from: plan.fielder, to: cover, release, arrive, catchMotion });
      if (contested) {
        close = target;
        thrown = arrive;
      }
    }
  }
  const infieldHit = plan.fielder.length < 3 && !plan.fielder.endsWith("F");
  const called = moving
    .filter((s) => s === close || (s.bag === 0 && freeAt !== null && infieldHit))
    .sort((a, b) => a.arrive - b.arrive);
  // The picture is on the throw if there is one worth waiting for.
  const decisive = close ?? called[called.length - 1];
  called.forEach((runner) => {
    const { bag, arrive } = runner;
    // With a throw coming, umpires wait to see it land before they say anything.
    const t = Math.max(arrive + 0.5, runner === close ? thrown + 0.5 : 0);
    const more = runner !== decisive;
    callAtBag(draft, bag, { t, call: "safe", from: contactAt + MOVES_IN, beaten: arrive, more });
    settledAt = Math.max(settledAt, t);
  });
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
        slide: slideFor(ctx, runner.move, runner.bag),
      });
    } else {
      const finish = finishFor(runner, { close: runner === close, plan });
      runTo(ctx, runner.move, { bag: runner.bag, arrive: runner.arrive, finish });
    }
    settledAt = Math.max(settledAt, runner.arrive + 0.15);
    if (runner.bag === 3) {
      // Nobody gets up from a slide before it is over, and nobody goes in after the run that wins
      // it: they turn round for the hitter.
      const upAt = runner.arrive + (runner === close ? 1.85 : SCORED);
      // The catcher who waited for the throw stands in front of the plate.
      const by = runner === close && team === 1 ? PAST_PLATE : undefined;
      if (!draft.wonBy) headIn(draft, role, { t: upAt, team, jog: true, by });
    } else settleOnBag(draft, role, runner.bag, runner.arrive + 2.1);
  }
  return { settledAt, wonAt };
};

const TROT = 5.1;
/** At high speed the picture leaves the trot this long after the ball is gone. */
const QUICK_TROT = 7;

/** Everybody scores at a trot, in order, and is met at the plate. */
const roundTheBases = (ctx: PlayContext): number => {
  const { draft, event, contactAt, stage, pacing } = ctx;
  const met = pacing !== "fast" || event.endsGame;
  let last = contactAt;
  let hitterHome = contactAt;
  const runners: { actor: ActorDraft; home: number }[] = [];
  event.moves.forEach((move) => {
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
      finish: met ? "stop" : "score",
      speed: batter ? OUT_OF_BOX : undefined,
    });
    if (!met) headIn(draft, role, { t: arrive + SCORED, team: event.battingTeam, jog: true });
    last = Math.max(last, arrive);
    if (batter) hitterHome = arrive;
    else runners.push({ actor, home: arrive });
  });
  if (!met) return last;
  return celebrateHomeRun(draft, event, { runners, home: hitterHome, stage, pacing });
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
  {
    delivery,
    vary,
    stage,
    pacing,
  }: { delivery: Delivery; vary: Cosmetic; stage: Stage | null; pacing: Shown },
): number => {
  const contactAt = delivery.cross;
  // The delivery takes a pitcher well off the rubber, so balls go to where that leaves them.
  const spots = Object.fromEntries(
    DEFENSIVE_POSITIONS.map((p) => [p, draft.get(p).setsOffFrom(contactAt + REACT).at]),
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
  const ctx: PlayContext = { draft, event, plan, contactAt, vary, stage, pacing };

  const weak = event.contact === "weak_grounder" || event.contact === "pop_up";
  const sound = event.contact === "bunt" ? "bat_bunt" : weak ? "bat_weak" : "bat_solid";
  draft.sound(contactAt, sound, delivery.crossing, 1);

  const caughtAt = fieldBall(draft, plan, contactAt);
  if (caughtAt === null) {
    draft.revealAt = plan.clears ?? contactAt + 4;
    draft.highlight = [Math.max(0, delivery.release - 1), draft.revealAt + 1.5];
    const home = roundTheBases(ctx);
    return pacing === "fast" ? Math.min(home, draft.revealAt + QUICK_TROT) : home;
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
    // The last out of a game takes a moment to sink in, unless a fly ball just won it.
    const { score } = event.after;
    const lost = event.endsGame && score[event.battingTeam] < score[1 - event.battingTeam];
    const sinks = lost && pacing !== "fast";
    const goes = sinks ? batter.play("dejected", stop + 0.4, "stand", 2.6) : stop + 0.4;
    headIn(draft, "batter", { t: goes, team: event.battingTeam });
    const { at } = plan.fielded!;
    callCatch(draft, plan.fielder, {
      t: caughtAt + 0.5,
      from: contactAt + MOVES_IN,
      at: [at[0], at[2]],
    });
  }
  if (plan.fielder.endsWith("F") && !CAUGHT.has(event.result ?? ""))
    callFair(draft, { angle: plan.angle, contactAt, landsAt: plan.segments[0].t1 });
  const outs = throwOutRunners(ctx, caughtAt);
  const retired = event.moves.some((m) => m.to === "out" && m.outAt !== undefined);
  const freeAt = retired ? null : quickestRelease(caughtAt, plan.fielded!.motion) + 0.2;
  const safe = advanceSafely(ctx, caughtAt, freeAt);
  draft.revealAt = Math.max(outs.settledAt, safe.settledAt, event.outs > 0 ? caughtAt + 0.15 : 0);
  // A game is won when the run scores, wherever everybody else is by then.
  const won = event.outs === 0 && safe.wonAt !== null;
  if (won) draft.revealAt = Math.min(draft.revealAt, safe.wonAt! + 0.1);
  draft.highlight = [Math.max(0, delivery.release - 1), draft.revealAt + 1.2];
  // Not over while the ball is still on its way to somebody.
  const lastCatch = Math.max(...draft.ball.map((b) => (b.kind === "flight" ? b.t1 : 0)));
  const over = Math.max(
    draft.revealAt + 1,
    caughtAt + 1.2,
    lastCatch + 0.3,
    draft.call?.until ?? 0,
  );
  // Whoever runs to cover or back up goes round the others, and so does a runner who only came
  // off the bag to look. Runners on their way and the ball come first.
  const back = new Set<ActorRole>(event.moves.filter((m) => m.from === m.to).map(roleOf));
  keepApart(draft.actors.values(), {
    since: contactAt,
    until: over,
    movable: (role) =>
      back.has(role) || DEFENSIVE_POSITIONS.some((who) => who === role && who !== plan.fielder),
  });
  // A hitter runs round a catcher who comes out after the ball.
  if (plan.fielder === "C")
    keepApart([draft.get("batter"), draft.get("C")], {
      since: contactAt,
      until: over,
      movable: (role) => role === "batter",
    });
  return over;
};
