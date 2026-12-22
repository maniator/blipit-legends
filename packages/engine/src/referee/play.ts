import type {
  Bag,
  BallPath,
  Effort,
  FielderNow,
  FieldIntent,
  GroundSpot,
  LivePlay,
  PlayerId,
  RunIntent,
  RunnerNow,
  ThrowTo,
  Why,
} from "../contract";
import { releaseTime } from "../people";
import {
  BAG_AT,
  ballAt,
  distance,
  HOME,
  isOnBag,
  LEG,
  loosePath,
  thrownPath,
  TICKS,
} from "../physics";
import type { Dice } from "../random";
import { caughtFly, forcedTo, outsNow, running } from "./live";

/** Facts of a play that screens, records and the scorer read afterwards. */
export type PlayFact =
  | { type: "fielded"; by: PlayerId; inAir: boolean; effort: Effort; tick: number }
  | { type: "misplayed"; by: PlayerId; how: "drop" | "throw"; effort: Effort; tick: number }
  | { type: "missed"; by: PlayerId; how: "dive" | "leap"; tick: number }
  | {
      type: "chose";
      by: PlayerId;
      what: "advance" | "throw" | "dive" | "leap";
      why: Why;
      tick: number;
    }
  | { type: "threw"; by: PlayerId; to: ThrowTo; tick: number }
  | { type: "touched"; runner: PlayerId; bag: Bag; tick: number }
  | { type: "out"; out: LivePlay["outs"][number] }
  | { type: "ballOver"; how: "fence" | "bounce" | "foul"; tick: number }
  | { type: "stopped"; tick: number };

/** How sure each fielder's hands and throws are: chance of a mistake, by player. */
export interface Hands {
  drop: Record<PlayerId, number>;
  wild: Record<PlayerId, number>;
}

/** Longest a play may last. Nothing should ever get here; it keeps a game from hanging. */
export const LONGEST = 30 * TICKS;
const STEP = 1 / TICKS;
const GLOVE = 1.05;

const outsIn = (play: LivePlay) => play.outsBefore + play.outs.length;

const touch = (play: LivePlay, runner: RunnerNow, bag: Bag, facts: PlayFact[]) => {
  runner.touched = bag;
  runner.along = bag * LEG;
  play.reached.push({ id: runner.id, bag, tick: play.tick });
  facts.push({ type: "touched", runner: runner.id, bag, tick: play.tick });
  if (bag === 4) {
    runner.done = "scored";
    play.scored.push({ id: runner.id, tick: play.tick });
  }
};

/** Seconds a dive and a leap last, the reach they add, and the time to get up again. */
const LUNGE = {
  dive: { lasts: 0.35, reach: 1.7, top: 1.3, after: 1.1 },
  leap: { lasts: 0.5, reach: GLOVE, top: 3.3, after: 0.3 },
};

/** Starts a dive or a leap, and ends one that came up empty. */
const lunge = (play: LivePlay, f: FielderNow, facts: PlayFact[]) => {
  const intent = play.intents[f.id] as FieldIntent | undefined;
  if (f.lunge) {
    if (play.tick < f.lunge.until) return;
    const { how } = f.lunge;
    land(play, f);
    facts.push({ type: "missed", by: f.id, how, tick: play.tick });
  } else if (intent?.do === "dive" || intent?.do === "leap") {
    if (play.tick < f.busyUntil || play.ball.mode === "held") return;
    f.lunge = { how: intent.do, until: play.tick + LUNGE[intent.do].lasts * TICKS };
  }
};

/** An order to dive was for one dive. Anything ordered since then still stands. */
const endLunge = (play: LivePlay, f: FielderNow) => {
  f.lunge = null;
  const isLunge = (intent: { do: string } | undefined) =>
    intent?.do === "dive" || intent?.do === "leap";
  if (isLunge(play.control[f.id]?.intent)) delete play.control[f.id];
  if (isLunge(play.intents[f.id])) delete play.intents[f.id];
};

/** Back to the ground, and up again. */
const land = (play: LivePlay, f: FielderNow) => {
  if (!f.lunge) return;
  f.busyUntil = play.tick + Math.round(LUNGE[f.lunge.how].after * TICKS);
  endLunge(play, f);
};

/** How hard it was to get to this ball. Picking one up off the ground is ordinary work. */
const effortOf = (play: LivePlay, f: FielderNow, inAir: boolean): Effort => {
  if (f.lunge) return f.lunge.how;
  const flatOut = f.speed * ((play.tick - f.busyUntil) / TICKS);
  return inAir && f.ran > 5 && f.ran > 0.9 * flatOut ? "running" : "routine";
};

const moveFielder = (play: LivePlay, f: FielderNow) => {
  const intent = play.intents[f.id];
  if (!intent || play.tick < f.busyUntil) return;
  const to =
    intent.do === "go" || intent.do === "dive"
      ? intent.to
      : intent.do === "cover"
        ? BAG_AT[intent.bag]
        : null;
  if (!to) return;
  const far = distance([f.x, f.z], to);
  const step = f.speed * STEP;
  f.ran += Math.min(far, step);
  if (far <= step) [f.x, f.z] = to;
  else {
    f.x += ((to[0] - f.x) / far) * step;
    f.z += ((to[1] - f.z) / far) * step;
  }
};

const moveRunner = (
  play: LivePlay,
  r: RunnerNow,
  ahead: RunnerNow | undefined,
  behind: RunnerNow | undefined,
  facts: PlayFact[],
) => {
  if (play.tick < r.starts) return;
  // After a catch there is only one way to go.
  const intent = r.mustReturn
    ? "retreat"
    : ((play.intents[r.id] as RunIntent | undefined)?.do ?? "hold");
  const step = r.speed * STEP;
  if (intent === "advance") {
    let to = r.along + step;
    // Nobody may pass the runner in front.
    if (ahead) to = Math.max(r.along, Math.min(to, ahead.along - 0.5));
    const next = (r.touched + 1) as Bag;
    if (to >= next * LEG) touch(play, r, next, facts);
    else r.along = to;
  } else if (intent === "retreat") {
    const bag = r.mustReturn ? r.from : r.touched;
    // Nor may anyone go back to a bag, or past a runner, that is behind them.
    const free = behind ? Math.max(bag * LEG, behind.along + 0.5) : bag * LEG;
    r.along = Math.min(r.along, Math.max(free, r.along - step));
    if (r.along === bag * LEG) {
      r.touched = bag;
      r.mustReturn = false;
    }
  }
};

const release = (play: LivePlay, path: BallPath) => {
  play.ball = { mode: "loose", path };
};

/** Where a throw is aimed. */
const targetOf = (play: LivePlay, to: ThrowTo): GroundSpot => {
  if (typeof to === "number") return BAG_AT[to];
  const mate = play.fielders.find((f) => f.id === to);
  return mate ? [mate.x, mate.z] : HOME;
};

const throwBall = (
  play: LivePlay,
  f: FielderNow,
  to: ThrowTo,
  hands: Hands,
  dice: Dice,
  facts: PlayFact[],
) => {
  play.throws++;
  const wild = dice.chance("wild", play.throws, f.spot) < (hands.wild[f.id] ?? 0);
  const side = dice.chance("wildSide", play.throws) < 0.5 ? -1 : 1;
  const at = targetOf(play, to);
  play.ball = {
    mode: "thrown",
    path: thrownPath([f.x, f.z], at, f.arm, wild ? side * 3.2 : 0, play.tick),
    to,
    wild,
  };
  f.busyUntil = play.tick + 20;
  facts.push({ type: "threw", by: f.id, to, tick: play.tick });
};

const mistake = (
  play: LivePlay,
  by: PlayerId,
  how: "drop" | "throw",
  inAir: boolean,
  effort: Effort,
  facts: PlayFact[],
) => {
  play.errors.push({ id: by, tick: play.tick, how, inAir, effort });
  play.firstUp ??= by;
  facts.push({ type: "misplayed", by, how, effort, tick: play.tick });
};

const gather = (play: LivePlay, f: FielderNow, inAir: boolean, facts: PlayFact[]) => {
  const effort =
    play.ball.mode === "batted" ? effortOf(play, f, inAir) : (f.lunge?.how ?? "routine");
  land(play, f);
  play.ball = { mode: "held", by: f.id, since: play.tick };
  play.handled.push(f.id);
  play.firstUp ??= f.id;
  facts.push({ type: "fielded", by: f.id, inAir, effort, tick: play.tick });
  if (!inAir) return;
  caughtFly(play);
  const batter = play.runners.find((r) => r.from === 0);
  if (batter && batter.done === null)
    putOut(play, { id: batter.id, how: "caught", at: null }, facts);
};

const putOut = (
  play: LivePlay,
  out: Pick<LivePlay["outs"][number], "id" | "how" | "at">,
  facts: PlayFact[],
) => {
  const runner = play.runners.find((r) => r.id === out.id)!;
  runner.done = "out";
  const { id, how, at } = out;
  const made = { id, how, credit: [...play.handled], at, tick: play.tick };
  play.outs.push(made);
  facts.push({ type: "out", out: made });
  // The fielder who made the out starts the next one.
  play.handled = play.handled.slice(-1);
};

const moveBall = (play: LivePlay, hands: Hands, dice: Dice, facts: PlayFact[]) => {
  const { ball, tick } = play;
  if (ball.mode === "held") return;
  const at = ballAt(ball.path, tick);
  const { leaves } = ball.path;
  if (leaves && tick >= leaves.tick) {
    play.over = leaves.how;
    facts.push({ type: "ballOver", how: leaves.how, tick });
    if (leaves.how === "foul") return;
    for (const r of running(play)) {
      const last = leaves.how === "fence" ? 4 : Math.min(4, r.from + 2);
      while (r.touched < last) touch(play, r, (r.touched + 1) as Bag, facts);
    }
    return;
  }
  const gone = tick - ball.path.startTick;
  if (gone < 6) return;
  let near: FielderNow | null = null;
  let least = Infinity;
  // Nobody cuts off a throw on its way to a bag.
  const there =
    ball.mode !== "thrown" ||
    distance([at.x, at.z], targetOf(play, ball.to)) < 4 ||
    gone > ball.path.lands;
  if (there)
    for (const f of play.fielders) {
      const far = distance([f.x, f.z], [at.x, at.z]);
      const reach = Math.max(
        f.lunge ? LUNGE[f.lunge.how].reach : GLOVE,
        ball.mode === "thrown" ? 1.5 : 0,
      );
      const top = f.lunge ? LUNGE[f.lunge.how].top : 2.6;
      if (tick >= f.busyUntil && at.height <= top && far < reach && far < least) {
        least = far;
        near = f;
      }
    }
  if (near) {
    const inAir = ball.mode === "batted" && !at.landed;
    const dropped =
      ball.mode === "batted" &&
      dice.chance("glove", near.spot, play.errors.length) <
        (hands.drop[near.id] ?? 0) * (inAir ? 0.5 : 1);
    if (!dropped) return gather(play, near, inAir, facts);
    mistake(play, near.id, "drop", inAir, effortOf(play, near, inAir), facts);
    endLunge(play, near);
    near.busyUntil = tick + 40;
    const angle = dice.chance("bobble", play.errors.length) * 6.283;
    release(play, loosePath(angle, 2 + 3 * dice.chance("kick"), tick, [at.x, at.z]));
    if (play.foul) {
      play.over = "foul";
      facts.push({ type: "ballOver", how: "foul", tick });
    }
    return;
  }
  if (ball.mode === "thrown" && gone > ball.path.lands + 5) {
    const thrower = play.handled[play.handled.length - 1];
    if (ball.wild && thrower) mistake(play, thrower, "throw", false, "routine", facts);
    release(play, ball.path);
  }
};

/**
 * Moves everything on the field one fiftieth of a second, by what each player is trying to do,
 * and rules on what happened. Returns true when the players should think again at once.
 */
export const tickPlay = (play: LivePlay, hands: Hands, dice: Dice, facts: PlayFact[]): boolean => {
  const before = facts.length;
  play.tick++;
  const held = play.ball.mode === "held" ? play.ball : null;
  for (const f of play.fielders) {
    lunge(play, f, facts);
    moveFielder(play, f);
    const intent = play.intents[f.id];
    const wait = releaseTime(f.spot) * TICKS;
    if (held?.by === f.id && intent?.do === "throw" && play.tick - held.since >= wait)
      throwBall(play, f, intent.to, hands, dice, facts);
  }
  const runners = running(play);
  runners.forEach((r, i) => moveRunner(play, r, runners[i - 1], runners[i + 1], facts));
  moveBall(play, hands, dice, facts);
  if (play.ball.mode === "held") {
    const { by, since } = play.ball;
    const holder = play.fielders.find((f) => f.id === by)!;
    for (;;) {
      const [out] = outsIn(play) < 3 ? outsNow(play, holder, since) : [];
      if (!out) break;
      putOut(play, out, facts);
    }
  }
  const settled =
    play.ball.mode === "held" &&
    running(play).every(
      (r) =>
        isOnBag(r.along) &&
        !r.mustReturn &&
        !forcedTo(play, r) &&
        play.intents[r.id]?.do !== "advance",
    );
  play.quiet = settled ? play.quiet + 1 : 0;
  return facts.length > before;
};

/** Whoever is still in the air when a play ends came up empty too. */
export const endPlay = (play: LivePlay, facts: PlayFact[]): void => {
  for (const f of play.fielders)
    if (f.lunge) facts.push({ type: "missed", by: f.id, how: f.lunge.how, tick: play.tick });
};

/** True once nothing more can happen. A play that ran far too long sends runners to their bags. */
export const isPlayOver = (play: LivePlay, facts: PlayFact[]): boolean => {
  if (play.over || outsIn(play) >= 3 || play.quiet >= 10) return true;
  if (play.tick < LONGEST) return false;
  // From the back, so that everyone gets a bag of their own.
  let last = 0;
  for (const r of running(play).reverse()) {
    if (r.mustReturn) r.touched = r.from;
    r.mustReturn = false;
    while (r.touched <= last) touch(play, r, (r.touched + 1) as Bag, facts);
    r.along = r.touched * LEG;
    last = r.touched;
  }
  facts.push({ type: "stopped", tick: play.tick });
  return true;
};
