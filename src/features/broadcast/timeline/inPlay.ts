import type { DefensivePosition, GroundPoint } from "@blipit/scene3d/field/geometry";
import {
  BAG_MIDDLES,
  DEFENSIVE_POSITIONS,
  distance,
  yawToward,
} from "@blipit/scene3d/field/geometry";
import { getMotionInfo } from "@blipit/scene3d/motion";
import { turnSeconds } from "@blipit/scene3d/motion/footwork";
import type { MotionName } from "@blipit/scene3d/motion/types";
import { throwTime } from "@blipit/scene3d/timeline/ballistics";
import type { Cosmetic } from "@blipit/scene3d/timeline/cosmetic";
import { turnBy } from "@blipit/scene3d/timeline/sampling";
import type { ActorRole, Pacing } from "@blipit/scene3d/timeline/types";
import type { PitchEvent, RunnerMove } from "@feat/gameplay/context/playEvents";
import { battedBallOf } from "@feat/gameplay/context/playEvents";

import type { ActorDraft } from "./actorDraft";
import type { Finish, Run } from "./baserunning";
import {
  bluff,
  everyoneWaits,
  FROM_BAG,
  headIn,
  leaveBag,
  naturalArrival,
  partWay,
  runAnyway,
  runBases,
  runUntilGone,
  SCORED,
  SETS_OFF,
  settleOnBag,
  slidesAgainst,
  slideVariety,
  waitOnBag,
} from "./baserunning";
import type { BattedPlan } from "./battedBall";
import { planBattedBall } from "./battedBall";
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
  secondsToCover,
  supportPlay,
} from "./fielding";
import { quickestRelease, REACT, stepsAfter } from "./handling";
import { keepApart } from "./keepApart";
import type { Delivery } from "./pitchSequence";
import { routeLength } from "./route";
import type { ScriptDraft } from "./scriptDraft";
import { squaredBetween } from "./scriptDraft";
import type { Stage } from "./stage";
import { directionOf } from "./toward";
import { throwAway } from "./wildThrow";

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
  const [middle, front] = [BAG_MIDDLES[bag], inFrontOf(bag)];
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

/** Seconds of waiting for a teammate from which a fielder brings the ball closer. */
const CARRIES = 0.35;
/** Metres from the bag from which they toss it. */
const TOSSES = 4;

/** Runs toward a bag with the ball while there is nobody to throw it to yet. Returns where to. */
const carry = (
  draft: ScriptDraft,
  role: DefensivePosition,
  { t0, t1, toward, stopAt }: { t0: number; t1: number; toward: GroundPoint; stopAt: number },
): GroundPoint => {
  const from = draft.get(role).where(t0).at;
  const metres = distance(from, toward);
  const k = Math.min(1 - stopAt / metres, ((t1 - t0 - 0.3) * 4) / metres);
  if (k <= 0) return from;
  const at: GroundPoint = [
    from[0] + (toward[0] - from[0]) * k,
    from[1] + (toward[1] - from[1]) * k,
  ];
  draft.get(role).go({ t0, t1, via: [at], then: "field_ready" });
  return at;
};

/** Metres to leave beside the way of someone who takes the ball to the bag alone. */
const BESIDE = 1.5;
/** The same beside the way of a hitter who comes wide round first. */
const ROUNDS = 2.8;

/** Moves a spot to the side of somebody's way, if it is on it. */
const stepOff = (
  spot: GroundPoint,
  { from, to, beside = BESIDE }: { from: GroundPoint; to: GroundPoint; beside?: number },
): GroundPoint => {
  const metres = Math.max(0.01, distance(from, to));
  const [ux, uz] = [(to[0] - from[0]) / metres, (to[1] - from[1]) / metres];
  const [dx, dz] = [spot[0] - from[0], spot[1] - from[1]];
  const ahead = dx * ux + dz * uz;
  const aside = dx * uz - dz * ux;
  if (ahead < -beside || ahead > metres + beside || Math.abs(aside) >= beside) return spot;
  const by = (aside < 0 ? -beside : beside) - aside;
  return [spot[0] + uz * by, spot[1] - ux * by];
};

/** Metres from second within which a ball picked up leaves no room between it and the bag. */
const CLOSE_BY = 4;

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

/** Metres a second at which an infielder takes a grounder to their own bag. */
const TO_OWN_BAG = 4.8;
/** Seconds and metres in which they slow down past it. */
const PEELS_OFF = 1;
const PAST_BAG = 2.9;
/** Straight across the way of whoever runs to this bag, on the side they are headed for. */
const HOME_PLATE: GroundPoint = [0, 0];
const peelsOff = (bag: Bag, heading: number): GroundPoint => {
  const middle = bagSpot(bag);
  const lane = yawToward(bag === 0 ? HOME_PLATE : bagSpot((bag - 1) as Bag), middle);
  const across = lane + (Math.sin(heading - lane) < 0 ? -Math.PI / 2 : Math.PI / 2);
  return [middle[0] + Math.sin(across) * PAST_BAG, middle[1] + Math.cos(across) * PAST_BAG];
};
/** Farther round than this, radians, and the first stride would cross the legs. */
const OPENS_UP = 0.8;
/** The longest a fielder with the ball takes to come round before setting off. */
const HURRIES_ROUND = 0.45;

/** Somebody with a grounder in the glove steps round toward the bag. Returns when they can run. */
const turnsToward = (actor: ActorDraft, t: number, to: GroundPoint): number => {
  const { at, yaw } = actor.where(t);
  const round = turnBy(0, yawToward(at, to) - yaw, 1);
  const over = Math.abs(round) - OPENS_UP;
  if (over <= 0) return t;
  actor.loop("stand", t);
  return actor.face(t, yaw + Math.sign(round) * over, HURRIES_ROUND);
};

/** With less than this left, seconds, somebody covering a bag comes round in the last strides. */
const COMES_ROUND = 0.35;
const SETTLES = 0.55;
const STOPS_AND_TURNS = 0.55;
/** From getting to a bag until the ball can come, seconds: at first they turn their back on it to get there. */
const setsUp = (bag: Bag): number => (bag === 0 ? 1.65 : 0.6);
/** One pair of steps on the bag turns this far, radians. More than that begins on the way there. */
const ONE_PAIR = 1.5;
const LITTLE = 0.7;
/** The most, radians, that the way to the bag bends toward the throw, and over how many metres. */
const BENDS = 0.95;
const BENDS_OVER = 2.1;
/** Metres a second at which somebody jogs to a bag with time to spare. */
const EASY = 3.8;

/** Round toward the throw on the way in, so that a step or two on the bag does the rest. */
const wayToBag = (
  from: GroundPoint,
  spot: GroundPoint,
  { yaw, left }: { yaw: number; left: number },
): GroundPoint[] => {
  if (distance(from, spot) < 2 * BENDS_OVER) return [spot];
  const ahead = yawToward(from, spot);
  const turn = turnBy(0, yaw - ahead, 1);
  const bend = Math.sign(turn) * Math.min(BENDS, Math.max(0, Math.abs(turn) - left));
  if (Math.abs(bend) < 0.1) return [spot];
  const back = ahead + bend + Math.PI;
  return [[spot[0] + Math.sin(back) * BENDS_OVER, spot[1] + Math.cos(back) * BENDS_OVER], spot];
};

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
  const from = actor.setsOffFrom(t0).at;
  const straight = t0 + secondsToCover(distance(from, spot));
  // Without the time to stop and turn, more of it has to happen on the way.
  const via = wayToBag(from, spot, { yaw, left: pinned - straight < STOPS_AND_TURNS ? LITTLE : ONE_PAIR }); // prettier-ignore
  const metres = via.reduce((sum, to, i) => sum + distance(i ? via[i - 1] : from, to), 0);
  const before = via[via.length - 2] ?? from;
  const rest = turnSeconds(turnBy(0, yaw - yawToward(before, spot), 1));
  // No sooner than the turn needs, as long as they can jog it.
  const unhurried = Math.min(pinned - rest, t0 + metres / EASY + 0.5);
  const t1 = Math.min(pinned, Math.max(t0 + secondsToCover(metres), unhurried));
  actor.go({ t0, t1, via, then });
  // With the ball nearly there they come round in the last strides instead.
  if (pinned - t1 < COMES_ROUND) actor.settleFacing(t1, yaw, SETTLES);
  else actor.face(t1, yaw, pinned - t1);
};

/** Whoever fields the ball in the infield, for runners to go round. */
const fielderInWay = ({ draft, plan }: PlayContext): Run["around"] =>
  plan.fielder.endsWith("F") ? undefined : (t) => draft.get(plan.fielder).where(t).at;

/** Fielders retire runners on the bases, one throw after another. */
const throwOutRunners = (ctx: PlayContext, caughtAt: number): Outcome => {
  const { draft, event, plan, contactAt } = ctx;
  const outs = event.moves
    .filter((m) => m.to === "out" && m.outAt !== undefined)
    .sort((a, b) => (b.outAt ?? 0) - (a.outAt ?? 0));
  let holder: DefensivePosition = plan.fielder;
  let ready = quickestRelease(caughtAt, plan.fielded?.motion ?? "field_ground");
  let settledAt = caughtAt;
  const around = fielderInWay(ctx);
  outs.forEach((move, i) => {
    const bag = move.outAt as Bag;
    const more = i < outs.length - 1;
    const cover = coverFor(bag, plan.fielder, plan.beaten?.by);
    let from = draft.get(holder).where(ready).at;
    const onward = more ? bagSpot(outs[i + 1].outAt as Bag) : undefined;
    const spot = onward ? pivotSpot(draft.get(cover), { bag, from, onward }) : inFrontOf(bag);
    let metres = distance(from, spot);
    let arrive: number;
    const sets = stepsAfter(caughtAt, plan.fielded?.motion ?? "field_ground");
    const breaks = contactAt + breaksFor(bag, cover);
    // When whoever covers can have the ball, and when the fielder can be on the bag with it.
    const reachable =
      breaks +
      setsUp(bag) +
      secondsToCover(distance(draft.get(cover).setsOffFrom(breaks).at, spot));
    const onFoot = sets + distance(from, edgeOf(bag)) / (metres < 7 ? 4.6 : 5.2) + 0.25;
    const inTime = Math.max(
      reachable - setsUp(bag) + setsUp(1),
      naturalArrival(move.from, bag, contactAt) - 0.3,
    );
    const alone = i === 0 && !more && AT_HOME[bag].includes(holder);
    const unassisted = alone && (metres < 7 || onFoot < inTime);
    if (unassisted) {
      // Close enough to take it to their own bag unassisted.
      const step = edgeOf(bag);
      const actor = draft.get(holder);
      const setOff = turnsToward(actor, sets, step);
      arrive = setOff + distance(from, step) / (metres < 7 ? TO_OWN_BAG : 5.3) + 0.2;
      // Over the bag in stride, and out of the way of whoever comes through.
      const off = peelsOff(bag, yawToward(from, step));
      actor.go({ t0: setOff, t1: arrive, via: [step], carry: true, turnIn: 0.3, onward: off, tags: true }); // prettier-ignore
      const speed = actor.speedAt(arrive - 0.01);
      const stops = arrive + PEELS_OFF;
      actor.go({ t0: arrive, t1: stops, via: [off], behind: from, from: speed, gait: "jog" });
      // Whoever came to cover sees it is not needed and leaves them the room.
      const helper = draft.get(cover);
      const start = helper.setsOffFrom(breaks).at;
      const far = distance(start, spot);
      const k = Math.max(0, 1 - STANDS_BACK / far);
      const short: GroundPoint = [
        start[0] + (spot[0] - start[0]) * k,
        start[1] + (spot[1] - start[1]) * k,
      ];
      const stop = stepOff(short, { from, to: step });
      const t1 = breaks + k * secondsToCover(far);
      helper.go({ t0: breaks, t1, via: [stop], yaw: yawToward(stop, step), then: "field_ready" });
    } else {
      const inbound = draft.get(cover);
      const free = ready;
      let release = Math.max(free, reachable - throwTime(metres));
      if (i === 0 && release - free > CARRIES) {
        // Nobody there yet: on toward the bag with the ball, rather than stand and wait.
        const t1 = release - 0.4;
        from = carry(draft, holder, { t0: sets, t1, toward: spot, stopAt: TOSSES });
        metres = distance(from, spot);
        release = Math.max(release, reachable - throwTime(metres));
      }
      const near = metres < 7 && i === 0 && !more;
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
    runTo(ctx, move, { bag, arrive: beaten, finish: bag === 0 ? "through" : "slide", around });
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
  { bag, holds = 0, ...run }: Pick<Run, "arrive" | "finish" | "around"> & { bag: Bag; holds?: number }, // prettier-ignore
): void => {
  const batter = move.from === "batter";
  runBases(ctx.draft, roleOf(move), {
    from: move.from,
    to: bag,
    start: batter ? leaveBox(ctx) : ctx.contactAt + SETS_OFF + holds,
    ...run,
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

/** Seconds a ball is in the air from which there is time to get back to the bag. */
const QUICKEST_TAG = 1.2;
/** Seconds between two runners on the same bag. */
const APART = 0.9;
/** Metres a second below which a throw would be lobbed, from the outfield and the infield. */
const EASIEST = { outfield: 25, infield: 28 };
/** Seconds behind the runner from which an infielder keeps the ball. */
const HOPELESS = 0.8;

/** When a ball in the air is caught or comes down. */
const landsAt = ({ segments }: BattedPlan): number => segments[0].t1;

/**
 * Whether a runner waits on the bag while the ball is up. On third, and on second under a deep fly,
 * that goes by what everybody can see, so it says nothing about how the play ends. Otherwise
 * runners who will stay come off a few steps, as they do, and only the ones who go on the catch
 * wait for it.
 */
const waits = (
  { event, plan, contactAt }: Pick<PlayContext, "event" | "plan" | "contactAt">,
  { from, to }: RunnerMove,
): boolean => {
  if (from === "batter" || event.before.outs === 2) return false;
  const hang = landsAt(plan) - contactAt;
  const [fly] = plan.segments;
  const [x, , z] = fly.kind === "flight" ? fly.to : [0, 0, 0];
  if (plan.fielder.endsWith("F") && everyoneWaits(from, { hang, metres: Math.hypot(x, z) }))
    return true;
  return CAUGHT.has(event.result ?? "") && to !== from && hang > QUICKEST_TAG;
};

/** Seconds after the ball comes down that whoever waited on a bag is well clear of it. */
const CLEARS = 1.5;

/** Seconds a runner holds up because the one ahead is still waiting on the next bag. */
const holdsUp = (ctx: PlayContext, { from }: RunnerMove): number => {
  const ahead = ctx.event.moves.find((move) => from !== "batter" && move.from === from + 1);
  if (from === "batter" || !ahead || !waits(ctx, ahead)) return 0;
  const there = naturalArrival(from, (from + 1) as Bag, ctx.contactAt);
  return Math.max(0, landsAt(ctx.plan) + CLEARS - there);
};

/** The runners in the order they come round, none of them on the heels of the one ahead. */
const spread = <T extends { bag: Bag; from: Bag | "batter"; arrive: number; stays: boolean }>(
  runners: T[],
): T[] => {
  const order = ({ from }: T): number => (from === "batter" ? -1 : from);
  let ahead: T | null = null;
  for (const runner of [...runners].sort((a, b) => order(b) - order(a))) {
    if (runner.stays) continue;
    if (ahead && runner.bag >= ahead.bag)
      runner.arrive = Math.max(runner.arrive, ahead.arrive + APART);
    ahead = runner;
  }
  return runners;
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
  const lands = landsAt(plan);
  const infield = !plan.fielder.endsWith("F");
  let settledAt = contactAt;
  const safe = spread(
    event.moves
      .filter((m) => m.to !== "out")
      .map((move) => {
        const bag = bagOf(move.to);
        const from: Bag | "batter" = move.from;
        const holds = holdsUp(ctx, move);
        const start = waits(ctx, move) ? lands + FROM_BAG : contactAt + holds;
        return {
          move,
          bag,
          from,
          holds,
          arrive: naturalArrival(from, bag, start),
          stays: from === bag,
        };
      }),
  );
  const moving = safe.filter((s) => !s.stays);
  const won = winningRun(event, moving);
  const wonAt = won?.arrive ?? null;
  if (won) draft.wonBy = roleOf(won.move);
  // The throw goes after the lead runner it could plausibly get.
  const target = moving
    // Nobody throws behind the hitter from the outfield.
    .filter((s) => infield || s.bag !== 0)
    .filter((s) => s.arrive > (freeAt ?? 0) - 1 && (wonAt === null || s.bag === 3))
    // An infielder has a play at first, if anywhere.
    .sort((a, b) => (infield ? a.bag - b.bag : b.bag - a.bag))[0];
  let close: typeof target | undefined;
  let thrown = 0;
  const { error } = battedBallOf(event) ?? {};
  // In time, but away from the first baseman.
  const wild = infield && error?.kind === "throw" && error.position === plan.fielder;
  const atFirst = coverFor(0, plan.fielder, plan.beaten?.by);
  if (wild && freeAt !== null && plan.fielder !== atFirst) {
    settledAt = throwAway(draft, {
      from: plan.fielder,
      to: atFirst,
      release: freeAt - 0.2,
      contactAt,
    });
    // Out of the way of a hitter who goes on to second.
    if (safe.some(({ from, bag }) => from === "batter" && bag > 0)) {
      const thrower = draft.get(plan.fielder);
      const clear = freeAt + 1.2;
      const { at } = thrower.where(clear);
      const stop = stepOff(at, { from: bagSpot(0), to: bagSpot(1), beside: ROUNDS });
      if (distance(at, stop) > 0.2) thrower.go({ t0: clear, t1: clear + 1.4, via: [stop] });
    }
  } else if (
    freeAt !== null &&
    plan.fielded &&
    (target || (plan.fielder.endsWith("F") && wonAt === null))
  ) {
    const bag: Bag = target?.bag ?? 1;
    const cover = coverFor(bag, plan.fielder, plan.beaten?.by);
    let from = draft.get(plan.fielder).where(freeAt).at;
    let metres = distance(from, bagSpot(bag));
    const late = target ? target.arrive + (infield ? 0.12 : vary.range(0.18, 0.7)) : 0;
    // With time in hand they take something off the throw, rather than hold on to the ball.
    const easiest = metres / EASIEST[infield ? "infield" : "outfield"];
    let flightTime = Math.max(throwTime(metres), Math.min(late - freeAt, easiest));
    const pin = draft.get(cover);
    const breaks = contactAt + breaksFor(bag, cover);
    const covered =
      breaks + setsUp(bag) + secondsToCover(distance(pin.setsOffFrom(breaks).at, bagSpot(bag)));
    let release = Math.max(freeAt, late - flightTime, covered - flightTime);
    if (cover !== plan.fielder && release - freeAt > CARRIES) {
      // In with it a few steps meanwhile.
      const t0 = stepsAfter(caughtAt, plan.fielded.motion);
      from = carry(draft, plan.fielder, { t0, t1: release - 0.4, toward: bagSpot(bag), stopAt: TOSSES }); // prettier-ignore
      flightTime *= distance(from, bagSpot(bag)) / metres;
      metres = distance(from, bagSpot(bag));
      release = Math.max(release, late - flightTime, covered - flightTime);
    }
    const arrive = release + flightTime;
    const pointless = infield && target !== undefined && arrive - target.arrive > HOPELESS;
    // Too late for anybody: an infielder keeps the ball.
    if (cover !== plan.fielder && !pointless) {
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
  const called = moving
    .filter((s) => s === close || (s.bag === 0 && freeAt !== null && infield))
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
  const holder = draft.get(plan.fielder);
  const pickedUp = holder.where(freeAt ?? caughtAt).at;
  const around = fielderInWay(ctx);
  for (const runner of safe) {
    const role = roleOf(runner.move);
    const waiting = waits(ctx, runner.move) && plan.fielded;
    if (waiting) {
      const base = runner.from as Bag;
      waitOnBag(draft, role, { base, contactAt, lands, at: waiting.at });
    }
    if (runner.stays) {
      if (CAUGHT.has(event.result ?? "") && event.before.outs === 2)
        runAnyway(draft, role, { from: runner.bag, start: contactAt + SETS_OFF, lands, around });
      // Whoever tagged up and thinks better of it comes off a few steps all the same.
      else {
        // With the ball right in front of him he holds where he is until it is thrown.
        const holds = infield && !waiting && runner.bag === 1;
        const ways = !holds ? undefined : distance(pickedUp, bagSpot(1)) < CLOSE_BY ? 0.4 : -1.6;
        const clear = holds ? (freeAt ?? contactAt) + 1.6 : undefined;
        bluff(draft, role, { base: runner.bag, t: waiting ? lands : contactAt, ways, clear });
      }
      continue;
    }
    if (waiting) {
      runBases(draft, role, {
        from: runner.from,
        to: runner.bag,
        ...leaveBag(draft, role, lands),
        arrive: runner.arrive,
        finish: finishFor(runner, { close: runner === close, plan }),
        slide: slideFor(ctx, runner.move, runner.bag),
      });
    } else {
      const finish = finishFor(runner, { close: runner === close, plan });
      const { bag, arrive, holds } = runner;
      runTo(ctx, runner.move, { bag, arrive, holds, finish, around });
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
/** Seconds after the ball clears the wall that a runner sets off. */
const SEES_IT_GONE = 0.4;
/** At high speed the picture leaves the trot this long after the ball is gone. */
const QUICK_TROT = 7;

/** Seconds at a trot from here over the bags that are left. */
const trotHome = (here: GroundPoint, from: Bag | "batter"): number => {
  const first = from === "batter" ? 0 : from + 1;
  const bags = ([0, 1, 2, 3] as const).slice(first).map(bagSpot);
  return routeLength([here, ...bags]) / TROT;
};

/** Everybody scores at a trot, in order, and is met at the plate. */
const roundTheBases = (ctx: PlayContext): number => {
  const { draft, event, plan, contactAt, stage, pacing } = ctx;
  const [fly] = plan.segments;
  const met = pacing !== "fast" || event.endsGame;
  let last = contactAt;
  let hitterHome = contactAt;
  const runners: { actor: ActorDraft; home: number; past?: number }[] = [];
  event.moves.forEach((move) => {
    const role = roleOf(move);
    const batter = move.from === "batter";
    let start = batter ? leaveBox(ctx) : contactAt + SETS_OFF;
    let from: Bag | "batter" = move.from;
    let speed = batter ? OUT_OF_BOX : undefined;
    let early: number | null = null;
    // On a bag or part way, they wait for this one to come down as for any other deep fly: a
    // runner who trots off at once would give it away.
    if (!batter && fly.kind === "flight" && event.before.outs < 2) {
      const base = move.from as Bag;
      const lands = plan.clears ?? landsAt(plan);
      if (waits(ctx, move)) waitOnBag(draft, role, { base, contactAt, lands, at: fly.to });
      else partWay(draft, role, { base, t: contactAt });
      start = Math.max(start, lands + SEES_IT_GONE);
    } else if (!batter) {
      const gone = (plan.clears ?? landsAt(plan)) + SEES_IT_GONE;
      const running = runUntilGone(draft, role, { from: move.from as Bag, start, gone });
      if (running) ({ from, start, speed } = running);
      else early = naturalArrival(move.from, 3, contactAt);
    }
    const arrive = early ?? start + trotHome(draft.get(role).where(start).at, from) + 0.6;
    const actor = draft.get(role);
    runBases(draft, role, {
      from,
      to: 3,
      start,
      arrive,
      // Over the plate before the ball is gone, it is a run like any other.
      finish: met && early === null ? "stop" : "score",
      speed,
    });
    if (!met) headIn(draft, role, { t: arrive + SCORED, team: event.battingTeam, jog: true });
    last = Math.max(last, arrive);
    if (batter) hitterHome = arrive;
    else runners.push({ actor, home: arrive, past: early === null ? undefined : actor.arrival });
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
  const tagging = event.moves
    .filter((move) => waits({ event, plan, contactAt }, move))
    .map(({ from }) => from as Bag);
  supportPlay(draft, { plan, contactAt, bags, tagging });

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
