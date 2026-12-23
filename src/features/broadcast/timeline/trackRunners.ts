import type { Track } from "@blipit/engine";
import type { GroundPoint } from "@blipit/scene3d/field/geometry";
import { distance } from "@blipit/scene3d/field/geometry";
import type { RecordedStep, RunnerMove } from "@feat/gameplay/context/playEvents";

import {
  backToBag,
  besideBag,
  bluff,
  type Finish,
  headIn,
  naturalArrival,
  runBases,
  SCORED,
  settleOnBag,
  turnFor,
} from "./baserunning";
import { callAtBag } from "./calls";
import type { Bag } from "./fielding";
import { bagSpot } from "./fielding";
import { follow, spotOn, type Stop, wayOf } from "./followTrack";
import type { LiveBall } from "./inPlay";
import {
  bagOf,
  CLOSE,
  leaveBox,
  MOVES_IN,
  OUT_OF_BOX,
  PAST_PLATE,
  roleOf,
  slideFor,
  winningRun,
} from "./inPlay";
import { TICKS } from "./recordedBall";

/** A ball that got to a bag, in somebody's glove. */
export interface BallAtBag {
  bag: Bag;
  t: number;
}

export interface OutOnBases {
  id: string;
  t: number;
  how: "force" | "tag" | "doubledOff";
  /** Null for a tag, wherever it was. */
  bag: Bag | null;
}

interface Bases {
  play: { track: Track; steps: RecordedStep[] };
  caughtAt: number | null;
  byInfield: boolean;
  atBags: BallAtBag[];
  outs: OutOnBases[];
  /** Before this nobody leaves, not even a runner who goes with the pitch. */
  earliest: number;
}

/** Metres a second and seconds: what the fastest runner needs for a stretch. */
const FASTEST = 8.6;
const GETS_GOING = 0.35;
/** Metres a second over the last strides to a bag. */
const LAST_STRIDES = 7.6;
/** Metres short of a bag from which a tagged runner is already on the way down. */
const SLIDES_FROM = 4;
/** Metres off the bag, lead included, from which a runner who stays went on a trip of their own. */
const WANDERS = 9;
/** Metres from where they were as the ball was hit that still count as waiting there. */
const WAITS = 2.5;
/** Seconds longer than flat out that somebody needs who pulls up on a bag. */
const SLOWS_DOWN = 0.8;
const LEG = 27.43;

interface Trip {
  move: RunnerMove;
  way: Stop[];
  /** When they touched each bag, in order. */
  touched: { bag: Bag; t: number }[];
  out: OutOnBases | undefined;
}

/** Metres along the bases that these moves cover, at least. */
const metresTo = (from: Bag | "batter", to: Bag): number =>
  (from === "batter" ? to + 1 : to - from) * LEG - (from === "batter" ? 0 : 4);

/** Everybody on the bases runs when and where the engine says. Returns when that is settled. */
export const runAsRecorded = (
  live: LiveBall,
  { play, caughtAt, byInfield, atBags, outs, earliest }: Bases,
): { settledAt: number; wonAt: number | null } => {
  const { draft, event, contactAt } = live;
  const { battingTeam: team } = event;
  const clock = (tick: number): number => contactAt + tick / TICKS;
  let settledAt = contactAt;

  /** The ball that made it close for a runner who got to a bag at `t`. */
  const contestAt = (bag: Bag, t: number): number | undefined =>
    atBags
      .map((ball) => ball.bag === bag && ball.t)
      .find((ballT): ballT is number => ballT !== false && ballT > t - 2 && ballT < t + CLOSE);

  const trips = event.moves.map((move): Trip => {
    const id = move.playerId ?? "";
    const touched = play.steps.flatMap((step) =>
      step.type === "touched" && step.runner === id
        ? [{ bag: (step.bag - 1) as Bag, t: clock(step.tick) }]
        : [],
    );
    const way = wayOf(play.track, id, contactAt);
    return { move, way, touched, out: outs.find((one) => one.id === id) };
  });

  /** When someone sets off for good: at once, or from the bag after a catch. */
  const startOf = ({ move, way }: Trip, { to, arrive }: { to: Bag; arrive: number }): number => {
    if (move.from === "batter") return leaveBox(live);
    const base = bagSpot(move.from);
    if (caughtAt !== null) {
      const left = way.findLast(
        ({ at, t }) => t >= caughtAt - 0.1 && t < arrive && distance(at, base) < 0.7,
      );
      if (left) {
        const actor = draft.get(roleOf(move));
        const spot = besideBag(move.from);
        const t0 = contactAt + 0.3;
        if (left.t > t0 + 1)
          actor.go({ t0, t1: Math.min(t0 + 1.5, left.t), via: [spot], yaw: actor.where(0).yaw });
        return left.t;
      }
    }
    // Whoever went with the pitch is well on the way as the ball is hit.
    const needed = metresTo(move.from, to) / FASTEST + GETS_GOING;
    // Some wait to see whether it is caught.
    const waits =
      way.findLast(({ at, t }) => t < arrive && distance(at, way[0].at) < WAITS)?.t ?? 0;
    return Math.max(earliest, Math.min(Math.max(contactAt + 0.22, waits - 0.3), arrive - needed));
  };

  /** When a fielder first has the ball at a bag that somebody gets to at `t`, or already did. */
  const ballBy = (bag: Bag, t: number): number | undefined =>
    atBags.filter((ball) => ball.bag === bag && ball.t > t - 2).sort((a, b) => a.t - b.t)[0]?.t;

  /** Runs somebody to a bag. Returns when they got there, and how. */
  const run = (
    trip: Trip,
    { to, arrive, finish: wanted }: { to: Bag; arrive: number; finish: Finish },
  ): { at: number; finish: Finish; ballAt?: number } => {
    const { from } = trip.move;
    const start = startOf(trip, { to, arrive });
    // Out of the box a hitter is a few strides up the line already, and running.
    const possible =
      from === "batter"
        ? start + (distance(draft.get("batter").where(start).at, bagSpot(0)) + to * LEG) / FASTEST
        : start + metresTo(from, to) / FASTEST + GETS_GOING;
    const there = Math.max(arrive, possible);
    const ballAt = ballBy(to, there);
    const stops = wanted === "round" && turnFor({ arrive: there, ballAt }) === 0;
    // Nobody pulls up on a bag with the ball right behind them. Otherwise they slow down into it.
    const hurried = stops && ballAt !== undefined && ballAt - there < CLOSE;
    const finish: Finish = hurried ? (to === 0 ? "through" : "slide") : wanted;
    const at = stops && !hurried ? Math.max(there, possible + SLOWS_DOWN) : there;
    runBases(draft, roleOf(trip.move), {
      ...{ from, to, start, finish, arrive: at, ballAt },
      slide: slideFor(live, trip.move, to),
      speed: from === "batter" ? OUT_OF_BOX : undefined,
    });
    return { at, finish, ballAt };
  };

  const lastOut = Math.max(...outs.map(({ t }) => t));
  const retire = (trip: Trip, out: OutOnBases): void => {
    const { move, way, touched } = trip;
    const role = roleOf(move);
    const here = spotOn(way, out.t);
    const reached = touched.at(-1)?.bag ?? move.from;
    const ahead = (reached === "batter" ? 0 : Math.min(3, reached + 1)) as Bag;
    const back = out.how === "doubledOff";
    // A tag counts for the bag it was nearest to, which can be the one they came from.
    const behind = (reached === "batter" ? 3 : reached) as Bag;
    const near = distance(here, bagSpot(behind)) < distance(here, bagSpot(ahead)) ? behind : ahead;
    const bag = out.bag ?? near;
    const left = distance(here, bagSpot(bag));
    const more = out.t < lastOut;
    let there = out.t;
    if (back || (out.how === "tag" && (left > SLIDES_FROM || bag !== ahead))) {
      // Caught between two bags, or on the way back to one.
      const start = move.from === "batter" ? leaveBox(live) : contactAt + 0.22;
      follow(draft.get(role), way, { from: start, until: out.t + 0.3, pace: FASTEST });
    } else {
      const beaten = Math.max(
        out.t + (out.how === "tag" ? 0.12 : 0.22),
        out.t + left / LAST_STRIDES,
      );
      there = run(trip, { to: bag, arrive: beaten, finish: bag === 0 ? "through" : "slide" }).at;
    }
    const close = !more && there - out.t < CLOSE;
    const t = close ? Math.max(there + 0.25, out.t + 0.75) : out.t + (more ? 0.5 : 0.75);
    callAtBag(draft, bag, { t, call: "out", from: contactAt + MOVES_IN, beaten: there, more });
    settledAt = Math.max(settledAt, t);
    headIn(draft, role, { t: there + 2, team });
  };

  /** The hitter whose fly is caught: as far as they got by then, and in. */
  const caught = ({ move, way, touched }: Trip): void => {
    const role = roleOf(move);
    const batter = draft.get(role);
    const at = caughtAt ?? contactAt + 1;
    const first = touched[0];
    let goes: number;
    if (first && first.t < at) {
      const start = leaveBox(live);
      const speed = OUT_OF_BOX;
      const arrive = first.t;
      runBases(draft, role, { from: "batter", to: 0, start, arrive, finish: "round", speed });
      goes = Math.max(at + 0.6, arrive + 1.4);
    } else {
      const start = leaveBox(live);
      goes = Math.max(at + 0.6, start + 0.7);
      const origin = batter.where(start).at;
      const spot = spotOn(way, at);
      const far = distance(origin, spot);
      const k = Math.min(1, ((goes - start) * 5) / Math.max(0.1, far));
      const via: GroundPoint[] = [
        [origin[0] + (spot[0] - origin[0]) * k, origin[1] + (spot[1] - origin[1]) * k],
      ];
      batter.go({ t0: start, t1: goes, from: OUT_OF_BOX, via });
    }
    const { score } = event.after;
    const lost = event.endsGame && score[team] < score[1 - team];
    if (lost && live.pacing !== "fast") goes = batter.play("dejected", goes, "stand", 2.6);
    headIn(draft, role, { t: goes, team });
  };

  /** The half was over before they got anywhere, though the event has them on the next bag. */
  const cutShort = ({ move, touched }: Trip): boolean =>
    event.endsHalf && outs.length > 0 && move.from === "batter" && touched.length === 0;

  const moving = trips
    .filter((trip) => trip.move.to !== "out" && trip.move.to !== trip.move.from && !cutShort(trip))
    .map((trip) => {
      const bag = bagOf(trip.move.to);
      // On a catch, what counts is where they got to after it.
      const touch = trip.touched.find(
        (one) => one.bag === bag && (caughtAt === null || one.t > caughtAt - 0.1),
      );
      const arrive = touch?.t ?? naturalArrival(trip.move.from, bag, contactAt);
      return { ...trip, bag, arrive, contested: contestAt(bag, arrive) };
    });
  const won = winningRun(event, moving);
  let wonAt: number | null = null;
  if (won) draft.wonBy = roleOf(won.move);
  const called = moving
    .filter((s) => s.contested !== undefined || (s.bag === 0 && byInfield && caughtAt === null))
    .sort((a, b) => a.arrive - b.arrive);
  // One picture for one call: the one with the ball nearest to it.
  const decisive = outs.length ? undefined : (called.findLast((s) => s.contested) ?? called.at(-1));

  for (const trip of trips) {
    const { move, out, way } = trip;
    if (move.to === "out") {
      if (out) retire(trip, out);
      else caught(trip);
    } else if (cutShort(trip)) {
      follow(draft.get("batter"), way, { from: leaveBox(live), pace: FASTEST });
    } else if (move.to === move.from) {
      const role = roleOf(move);
      const base = bagSpot(move.from as Bag);
      const roams = Math.max(...way.map(({ at }) => distance(at, base)), 0) > WANDERS;
      if (!roams) bluff(draft, role, { base: move.from as Bag, t: contactAt });
      else {
        follow(draft.get(role), way, { from: contactAt + 0.2, pace: FASTEST });
        // Once the half or the game is over nobody goes back.
        if (!event.endsHalf && !event.endsGame)
          settleOnBag(draft, role, move.from as Bag, Math.max(way.at(-1)!.t, contactAt + 2));
      }
    }
  }
  for (const trip of moving) {
    const { bag, contested, move } = trip;
    const role = roleOf(move);
    const close = contested !== undefined;
    const wanted: Finish =
      bag === 0
        ? byInfield
          ? "through"
          : "round"
        : close
          ? "slide"
          : bag === 3
            ? "score"
            : "round";
    const {
      at: arrive,
      finish,
      ballAt,
    } = run(trip, { to: bag, arrive: trip.arrive, finish: wanted });
    if (trip.move === won?.move) wonAt = arrive;
    if (called.some((one) => one.move === move)) {
      const t = Math.max(arrive + 0.5, close ? contested + 0.5 : 0);
      const more = decisive?.move !== move;
      callAtBag(draft, bag, { t, call: "safe", from: contactAt + MOVES_IN, beaten: arrive, more });
      settledAt = Math.max(settledAt, t);
    }
    settledAt = Math.max(settledAt, arrive + 0.15);
    if (bag !== 3) backToBag(draft, role, { to: bag, arrive, finish, ballAt });
    else if (!draft.wonBy)
      headIn(draft, role, {
        ...{ t: arrive + (close ? 1.85 : SCORED), team, jog: true },
        by: close && team === 1 ? PAST_PLATE : undefined,
      });
  }
  return { settledAt, wonAt };
};
