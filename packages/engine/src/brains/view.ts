import type {
  Bag,
  FieldIntent,
  FieldSpot,
  GroundSpot,
  LivePlay,
  PlayerId,
  RunIntent,
  ThrowTo,
} from "../contract";
import { isOutfield, releaseTime, turnTime } from "../people";
import {
  BAG_AT,
  ballAt,
  distance,
  fielderTime,
  isAtFence,
  LEG,
  LONG_THROW,
  REACH,
  relayFrom,
  restTick,
  runnerTime,
  throwTime,
  TICKS,
  TURN,
} from "../physics";

/** What anyone on the field can see. No dice, no throw that is about to go wrong. */
export interface FieldView {
  tick: number;
  outs: number;
  caught: boolean;
  throws: number;
  going: PlayerId | null;
  bunt: boolean;
  /** Seconds less that the runners want to spare for an extra base, by their team's strategy. */
  dares: number;
  ball:
    | { mode: "batted" | "loose"; path: Ball }
    | { mode: "thrown"; path: Ball; to: ThrowTo }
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
  /** Seconds by which the nearest fielder is late for a catch in the air; 99 when none is near. */
  shortBy: number;
  /** Fielders who can only get there with a dive, and where. */
  stretch: Readonly<Record<PlayerId, GroundSpot>>;
  backup: PlayerId | null;
  backupAt: GroundSpot;
  /** Who goes out to pass on a long throw, and where to. */
  relay: { id: PlayerId; at: GroundSpot } | null;
  cover: Partial<Record<Bag, PlayerId>>;
  /** Seconds until the ball could be in a glove at a bag. */
  ballTo: (bag: Bag) => number;
  /** Seconds until someone stands at a bag to take a throw. */
  coverIn: (bag: Bag) => number;
}

const { standing, dive, fence, pitcher } = REACH;
const NEVER = 99;
/** Seconds a dive can make up. */
const DIVE_GAIN = 0.2;
/** A fly in the air this long lets the defense sort out who takes it. */
const CAMPED = 2.4;
/** Seconds before a throw arrives at which it is clear that it is off line. */
const NEAR = 0.3;
/** Seconds under a fly that let a fielder get set for the throw. */
const SETTLED = 0.3;
/** Seconds of preference for a fly that several can reach: outfielders call off infielders. */
const CALLS: Record<FieldSpot, number> = {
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

/** Seconds by which a pitcher or catcher must be quicker to a hit ball than the infielder behind. */
const LEAVES: Partial<Record<FieldSpot, number>> = { P: 0.25, C: 0.25 };

const readyIn = (view: FieldView, f: Fielder): number =>
  Math.max(0, f.busyUntil - view.tick) / TICKS;
const travel = (view: FieldView, f: Fielder, to: GroundSpot, reach: number): number =>
  readyIn(view, f) + fielderTime(f, to, reach);

/** Seconds a runner needs to reach a bag ahead. */
export const runnerTo = (view: FieldView, r: Runner, bag: Bag): number =>
  Math.max(0, r.starts - view.tick) / TICKS +
  runnerTime(bag * LEG - r.along, r.pace, r.speed) +
  Math.max(0, bag - r.touched - 1) * TURN.costs;

interface Spot {
  at: GroundSpot;
  in: number;
  landed: boolean;
  height: number;
}
/** Where the ball will be low enough to play, from now until it lies still or is over the fence. */
const spotsOf = (view: FieldView, path: Ball): Spot[] => {
  const end = Math.max(view.tick, restTick(path));
  const spots: Spot[] = [];
  for (let tick = view.tick, step = 0; ; tick = Math.min(end, tick + step)) {
    const { x, z, height, landed } = ballAt(path, tick);
    // A fly may be low enough for only a tick or two before it hits the wall.
    step = landed ? (tick < 80 ? 2 : 5) : height < 5 ? 1 : 2;
    const gone = path.leaves !== null && tick >= path.leaves.tick;
    // Anywhere else a ball too high to catch standing up is on its way down to someone.
    const leaps = !landed && height >= standing.top && height < fence.top;
    if (
      tick >= end ||
      (height < standing.top && !(gone && !landed)) ||
      (leaps && !gone && isAtFence([x, z]))
    )
      spots.push({ at: [x, z], in: (tick - view.tick) / TICKS, landed, height });
    if (!(tick < end)) return spots;
  }
};

/** Seconds in hand to turn at the wall and jump. */
const LEAPS_IN = 0.1;

/** Seconds late beyond which nobody, on either team, cares how late. */
const HOPELESS = 1;

interface Chance {
  slack: number;
  leaps: boolean;
}
/** A ball that can be caught standing up is never leaped for. */
const isBetter = (one: Chance, than: Chance): boolean =>
  one.leaps === than.leaps ? one.slack > than.slack : one.leaps ? than.slack < 0 : one.slack >= 0;

interface Meet {
  f: Fielder;
  at: GroundSpot;
  in: number;
  /** Seconds, less a little for whoever has already gone for a ball on the ground. */
  rank: number;
}

const findChaser = (view: FieldView) => {
  const none = {
    chaser: null,
    meetAt: [0, 0] as GroundSpot,
    meetIn: NEVER,
    inAir: false,
    shortBy: NEVER,
    stretch: {} as Record<PlayerId, GroundSpot>,
    backup: null as PlayerId | null,
    backupAt: [0, 0] as GroundSpot,
  };
  if (view.ball.mode === "held") return none;
  const { path, mode } = view.ball;
  // A throw is for whoever it is meant for, until it has gone by.
  if (mode === "thrown" && view.tick <= path.startTick + path.lands + 2) return none;
  const batted = mode === "batted";
  const spots = spotsOf(view, path);
  const last = spots[spots.length - 1]!;
  const hang = path.lands / TICKS;
  let fly: (Meet & { score: number }) | null = null;
  let first: Meet | null = null;
  let behind: Meet | null = null;
  let shortBy = NEVER;
  const stretch: Record<PlayerId, GroundSpot> = {};
  let diver: { id: PlayerId; at: GroundSpot } | null = null;

  for (const f of view.fielders) {
    const ready = readyIn(view, f);
    // Whoever has gone for the ball stays with it unless someone else is clearly nearer.
    const going = view.intents[f.id]?.do === "go" ? 0.12 : 0;
    const reach = f.spot === "P" && batted ? pitcher.reach : standing.reach;
    let air: { slack: number; at: GroundSpot; in: number; leaps: boolean } | null = null;
    let ground: Meet | null = null;
    let miss = { short: NEVER, at: last.at };
    for (const s of spots) {
      // Most spots are out of the question even at full speed, and a second late is as good as never.
      const most = reach + f.speed * Math.max(0, s.in - ready + HOPELESS);
      const dx = s.at[0] - f.x;
      const dz = s.at[1] - f.z;
      if (dx * dx + dz * dz > most * most) continue;
      const slack = s.in - (ready + fielderTime(f, s.at, reach));
      const leaps = s.height >= standing.top;
      // Too late for a leap: no use going for that one, though runners can see it is close.
      if (leaps && slack < LEAPS_IN) {
        shortBy = Math.min(shortBy, LEAPS_IN - slack);
        continue;
      }
      if (!s.landed && batted && (!air || isBetter({ slack, leaps }, air)))
        air = { slack, at: s.at, in: s.in, leaps };
      if (slack >= 0) {
        ground = { f, at: s.at, in: s.in, rank: s.in - going };
        // Anything later is only of use for a fly that lets you settle under it.
        if (s.landed || !batted) break;
      } else if (s.landed && s.height < dive.top && -slack < miss.short)
        miss = { short: -slack, at: s.at };
    }
    if (air) {
      if (air.slack < 0 && -air.slack < shortBy) {
        shortBy = -air.slack;
        if (shortBy < DIVE_GAIN && f.spot !== "C") diver = { id: f.id, at: air.at };
      }
      if (air.slack >= 0) {
        const score =
          going + (hang >= CAMPED ? Math.min(air.slack, 3) + CALLS[f.spot] : 9 - air.in);
        if (!fly || score > fly.score) fly = { f, at: air.at, in: air.in, rank: air.in, score };
      }
    }
    const late = Math.max(last.in, travel(view, f, last.at, reach));
    ground ??= { f, at: last.at, in: late, rank: late - going };
    if (batted && !view.bunt) ground.rank += LEAVES[f.spot] ?? 0;
    if (!first || ground.rank < first.rank) first = ground;
    if (isOutfield(f.spot) && (!behind || ground.in < behind.in)) behind = ground;
    if (batted && !isOutfield(f.spot) && f.spot !== "C" && f.spot !== "P")
      if (miss.short < DIVE_GAIN + 0.1) stretch[f.id] = miss.at;
  }
  const best = fly ?? first;
  if (!best || !behind)
    return best ? { ...none, chaser: best.f.id, meetAt: best.at, meetIn: best.in } : none;
  // Nobody dives for what a teammate has standing up, or an infielder will pick up.
  if (fly || !isOutfield(best.f.spot)) for (const id of Object.keys(stretch)) delete stretch[id];
  if (diver && !fly) stretch[diver.id] = diver.at;
  // Behind the play, where the ball goes if it gets by.
  const past = ballAt(path, view.tick + (best.in + 0.8) * TICKS);
  const backup = view.fielders
    .filter((f) => isOutfield(f.spot) && f.id !== best.f.id)
    .map((f) => ({ f, far: fielderTime(f, [past.x, past.z], 0) }))
    .sort((a, b) => a.far - b.far)[0];
  return {
    chaser: best.f.id,
    meetAt: best.at,
    meetIn: Math.max(0, best.in),
    inAir: fly !== null,
    shortBy: fly ? 0 : shortBy,
    stretch,
    backup: backup?.f.id ?? null,
    backupAt: [past.x, past.z] as GroundSpot,
  };
};

const isCovering = (view: FieldView, id: PlayerId, bag: Bag): boolean => {
  const intent = view.intents[id];
  return intent?.do === "cover" && intent.bag === bag;
};

/** A middle infielder goes out when a throw from there would be too long. */
const findRelay = (
  view: FieldView,
  from: Fielder | undefined,
  at: GroundSpot,
): Reading["relay"] => {
  const { ball } = view;
  if (ball.mode === "thrown" && typeof ball.to !== "number") {
    // He gives a target, and only sees where it is really going once it is near.
    const down = ball.path.startTick + ball.path.lands;
    const man = view.fielders.find((f) => f.id === ball.to)!;
    const { x, z } = down - view.tick < NEAR * TICKS ? ballAt(ball.path, down) : man;
    return { id: ball.to, at: [x, z] };
  }
  if (!from || !isOutfield(from.spot) || ball.mode === "thrown") return null;
  const lead = view.runners[0];
  const to = BAG_AT[(lead ? Math.min(4, lead.touched + 1) : 2) as Bag];
  const far = distance(at, to);
  if (far <= LONG_THROW) return null;
  const spot = at[0] < 0 ? "SS" : "2B";
  const man = view.fielders.find((f) => f.spot === spot);
  if (!man) return null;
  const part = 42 / far;
  return { id: man.id, at: [at[0] + (to[0] - at[0]) * part, at[1] + (to[1] - at[1]) * part] };
};

/** Metres from a bag at which whoever has the ball looks after that bag too. */
const AT_HAND = 3;

const findCover = (
  view: FieldView,
  busy: PlayerId[],
  holder: Fielder | undefined,
): Partial<Record<Bag, PlayerId>> => {
  const free = view.fielders.filter((f) => !isOutfield(f.spot) && !busy.includes(f.id));
  const cover: Partial<Record<Bag, PlayerId>> = {};
  const order: Bag[] = [1, 4, 2, 3];
  // Nobody leaves another bag to join a teammate who is already there with the ball.
  const held = order.find((b) => holder && distance([holder.x, holder.z], BAG_AT[b]) < AT_HAND);
  if (holder && held) {
    cover[held] = holder.id;
    order.splice(order.indexOf(held), 1);
  }
  if (view.ball.mode === "thrown") {
    const { to } = view.ball;
    if (typeof to === "number") {
      order.splice(order.indexOf(to), 1);
      order.unshift(to);
    }
  }
  const coming = view.ball.mode === "thrown" ? view.ball.to : null;
  const firstIsOut = !free.some((f) => f.spot === "1B");
  for (const bag of order) {
    let best = -1;
    let least = Infinity;
    free.forEach((f, i) => {
      const far =
        distance([f.x, f.z], BAG_AT[bag]) +
        readyIn(view, f) * f.speed +
        // The pitcher covers first when the first baseman has gone for the ball.
        (f.spot === "P" ? (bag === 1 && firstIsOut ? -9 : 4) : 0) -
        // Whoever is on his way to a bag stays with it, above all when the ball is too.
        (isCovering(view, f.id, bag) ? (bag === coming ? 60 : 6) : 0) +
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
  const taker = by(holder ?? (view.ball.mode === "thrown" ? null : chase.chaser));
  const relay = findRelay(view, taker, holder && taker ? [taker.x, taker.z] : chase.meetAt);
  const busy = [taker?.id, relay?.id, ...Object.keys(chase.stretch)];
  const cover = findCover(
    view,
    busy.filter((id) => id !== undefined),
    by(holder),
  );
  const known: Partial<Record<Bag, number>> = {};
  const coverIn = (bag: Bag): number => {
    const f = by(cover[bag]);
    return (known[bag] ??= f ? travel(view, f, BAG_AT[bag], standing.reach) : NEVER);
  };
  /** Seconds until the ball is at a bag, for someone who can let go of it after `ready`. */
  const send = (f: Fielder, at: GroundSpot, ready: number, bag: Bag): number => {
    const far = distance(at, BAG_AT[bag]);
    const passes = isOutfield(f.spot) && far > relayFrom(bag);
    const flies = passes
      ? throwTime(42, f.arm) + releaseTime("SS", true) + throwTime(far - 42, 34)
      : throwTime(far, f.arm);
    return Math.max(ready + flies, coverIn(bag));
  };
  const from = (f: Fielder, at: GroundSpot, wait: number, bag: Bag, quick: boolean): number => {
    const settled = chase.inAir && wait - travel(view, f, at, standing.reach) > SETTLED;
    const turn = quick ? 0 : turnTime(f.spot, f.ran + distance([f.x, f.z], at), settled);
    return Math.min(
      wait +
        turn +
        fielderTime({ ...f, x: at[0], z: at[1], vx: 0, vz: 0 }, BAG_AT[bag], standing.reach),
      send(f, at, wait + Math.max(turn, releaseTime(f.spot, quick)), bag),
    );
  };
  const ballTo = (bag: Bag): number => {
    const ball = view.ball;
    if (ball.mode === "held") {
      const f = by(ball.by)!;
      const held = (view.tick - ball.since) / TICKS;
      const ready = Math.max(0, readyIn(view, f), releaseTime(f.spot, view.throws > 0) - held);
      return Math.min(
        travel(view, f, BAG_AT[bag], standing.reach),
        send(f, [f.x, f.z], ready, bag),
      );
    }
    if (ball.mode === "thrown") {
      const { to } = ball;
      const flies = Math.max(0, ball.path.lands - (view.tick - ball.path.startTick)) / TICKS;
      const rest = typeof to === "number" ? Math.max(flies, coverIn(to)) : flies;
      const f = by(typeof to === "number" ? cover[to] : to);
      if (to === bag || !f) return rest;
      return from(f, typeof to === "number" ? BAG_AT[to] : [f.x, f.z], rest, bag, true);
    }
    const f = by(chase.chaser);
    return f ? from(f, chase.meetAt, chase.meetIn, bag, false) : NEVER;
  };
  return { ...chase, relay, cover, ballTo, coverIn };
};
