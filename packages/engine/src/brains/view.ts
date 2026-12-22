import type { Bag, FieldIntent, GroundSpot, LivePlay, PlayerId, RunIntent } from "../contract";
import { isOutfield, releaseTime } from "../people";
import { BAG_AT, ballAt, distance, LEG, restTick, TICKS } from "../physics";

/** What anyone on the field can see. No dice, no throw that is about to go wrong. */
export interface FieldView {
  tick: number;
  outs: number;
  caught: boolean;
  throws: number;
  going: PlayerId | null;
  ball:
    | { mode: "batted" | "loose"; path: Ball }
    | { mode: "thrown"; path: Ball; to: Bag }
    | { mode: "held"; by: PlayerId; since: number };
  fielders: readonly Readonly<LivePlay["fielders"][number]>[];
  /** Runners still in the play, lead runner first. */
  runners: readonly Readonly<LivePlay["runners"][number]>[];
  /** Bag each runner has to reach. */
  forced: Readonly<Record<PlayerId, Bag>>;
  intents: Readonly<Record<PlayerId, FieldIntent | RunIntent>>;
}
type Ball = Extract<LivePlay["ball"], { path: unknown }>["path"];
type Fielder = FieldView["fielders"][number];
export type Runner = FieldView["runners"][number];

/** What everyone reads from the play: who gets the ball, who covers, and how long it takes. */
export interface Reading {
  chaser: PlayerId | null;
  meetAt: GroundSpot;
  /** Seconds until the chaser has it. */
  meetIn: number;
  /** The chaser should catch it before it lands. */
  inAir: boolean;
  backup: PlayerId | null;
  backupAt: GroundSpot;
  cover: Partial<Record<Bag, PlayerId>>;
  /** Seconds until the ball could be in a glove at a bag. */
  ballTo: (bag: Bag) => number;
  /** Seconds until someone stands at a bag to take a throw. */
  coverIn: (bag: Bag) => number;
}

const REACH = 0.8;
const NEVER = 99;

const readyIn = (view: FieldView, f: Fielder): number =>
  Math.max(0, f.busyUntil - view.tick) / TICKS;
const travel = (view: FieldView, f: Fielder, to: GroundSpot, slack: number): number =>
  readyIn(view, f) + Math.max(0, distance([f.x, f.z], to) - slack) / f.speed;

/** Seconds a runner needs to reach a bag ahead. */
export const runnerTo = (view: FieldView, r: Runner, bag: Bag): number =>
  Math.max(0, r.starts - view.tick) / TICKS + Math.max(0, bag * LEG - r.along) / r.speed;

const findChaser = (view: FieldView) => {
  const none = {
    chaser: null,
    meetAt: [0, 0] as GroundSpot,
    meetIn: NEVER,
    inAir: false,
    backup: null,
    backupAt: [0, 0] as GroundSpot,
  };
  if (view.ball.mode === "held") return none;
  const { path, mode } = view.ball;
  const end = Math.max(view.tick, restTick(path));
  const spots: { at: GroundSpot; in: number; landed: boolean; low: boolean }[] = [];
  for (let tick = view.tick; ; tick = Math.min(end, tick + 5)) {
    const ball = ballAt(path, tick);
    spots.push({
      at: [ball.x, ball.z],
      in: (tick - view.tick) / TICKS,
      landed: ball.landed,
      low: ball.height < 2.4,
    });
    if (tick >= end) break;
  }
  const last = spots[spots.length - 1]!;
  let best: { id: PlayerId; at: GroundSpot; in: number; landed: boolean } | null = null;
  let second: { id: PlayerId; at: GroundSpot; in: number } | null = null;
  for (const f of view.fielders) {
    const meet = spots.find((s) => s.low && travel(view, f, s.at, REACH) <= s.in);
    const mine = {
      id: f.id,
      at: (meet ?? last).at,
      in: meet ? meet.in : Math.max(last.in, travel(view, f, last.at, REACH)),
      landed: meet ? meet.landed : true,
    };
    if (!best || mine.in < best.in) best = mine;
    if (isOutfield(f.spot) && (!second || mine.in < second.in)) second = mine;
  }
  if (!best) return none;
  return {
    chaser: best.id,
    meetAt: best.at,
    meetIn: best.in,
    inAir: mode === "batted" && !best.landed,
    backup: second && second.id !== best.id ? second.id : null,
    backupAt: second ? second.at : last.at,
  };
};

const findCover = (view: FieldView, busy: PlayerId | null): Partial<Record<Bag, PlayerId>> => {
  const free = view.fielders.filter((f) => !isOutfield(f.spot) && f.id !== busy);
  const order: Bag[] = [1, 4, 2, 3];
  if (view.ball.mode === "thrown") {
    const to = view.ball.to;
    order.splice(order.indexOf(to), 1);
    order.unshift(to);
  }
  const cover: Partial<Record<Bag, PlayerId>> = {};
  for (const bag of order) {
    let best = -1;
    let least = Infinity;
    free.forEach((f, i) => {
      const far =
        distance([f.x, f.z], BAG_AT[bag]) +
        readyIn(view, f) * f.speed +
        (f.spot === "P" ? 4 : 0) +
        (f.spot === "C" && bag !== 4 ? 40 : 0);
      if (far < least) {
        least = far;
        best = i;
      }
    });
    if (best >= 0) cover[bag] = free.splice(best, 1)[0]!.id;
  }
  return cover;
};

export const readPlay = (view: FieldView): Reading => {
  const chase = findChaser(view);
  const by = (id: PlayerId | null | undefined) => view.fielders.find((f) => f.id === id);
  const holder = view.ball.mode === "held" ? view.ball.by : null;
  const cover = findCover(view, holder ?? (view.ball.mode === "thrown" ? null : chase.chaser));
  const coverIn = (bag: Bag): number => {
    const f = by(cover[bag]);
    return f ? travel(view, f, BAG_AT[bag], REACH) : NEVER;
  };
  const from = (f: Fielder, at: GroundSpot, wait: number, bag: Bag): number => {
    const far = distance(at, BAG_AT[bag]);
    return Math.min(
      wait + Math.max(0, far - REACH) / f.speed,
      Math.max(wait + releaseTime(f.spot) + far / f.arm, coverIn(bag)),
    );
  };
  const ballTo = (bag: Bag): number => {
    const ball = view.ball;
    if (ball.mode === "held") {
      const f = by(ball.by)!;
      const held = (view.tick - ball.since) / TICKS;
      const far = distance([f.x, f.z], BAG_AT[bag]);
      return Math.min(
        Math.max(0, far - REACH) / f.speed,
        Math.max(Math.max(0, releaseTime(f.spot) - held) + far / f.arm, coverIn(bag)),
      );
    }
    if (ball.mode === "thrown") {
      const rest = Math.max(
        0,
        ball.path.hang - (view.tick - ball.path.startTick) / TICKS,
        coverIn(ball.to),
      );
      const f = by(cover[ball.to]);
      if (ball.to === bag || !f) return rest;
      return from(f, BAG_AT[ball.to], rest, bag);
    }
    const f = by(chase.chaser);
    return f ? from(f, chase.meetAt, chase.meetIn, bag) : NEVER;
  };
  return { ...chase, cover, ballTo, coverIn };
};
