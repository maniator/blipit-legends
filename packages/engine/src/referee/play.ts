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
import { clamp, hypot } from "../math";
import { releaseTime, turnTime } from "../people";
import {
  BAG_AT,
  ballAt,
  distance,
  drift,
  fromRest,
  HOME,
  insidePark,
  isOnBag,
  isSurelyIn,
  LEG,
  loosePath,
  LUNGE_LASTS,
  lungeReach,
  moveToward,
  nextPace,
  REACH,
  thrownPath,
  TICKS,
  TURN,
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
  /** How often a hard chance gets away: 1 for an average fielder, never when absent. */
  hard: Record<PlayerId, number>;
}

/** Longest a play may last. Nothing should ever get here; it keeps a game from hanging. */
export const LONGEST = 30 * TICKS;

const outsIn = (play: LivePlay) => play.outsBefore + play.outs.length;

const touch = (play: LivePlay, runner: RunnerNow, bag: Bag, facts: PlayFact[]) => {
  runner.touched = bag;
  runner.along = bag * LEG;
  runner.pace *= TURN.keeps;
  play.reached.push({ id: runner.id, bag, tick: play.tick });
  facts.push({ type: "touched", runner: runner.id, bag, tick: play.tick });
  if (bag === 4) {
    runner.done = "scored";
    play.scored.push({ id: runner.id, tick: play.tick });
  }
};

/** Seconds on the ground after a dive or a leap: with the ball, and without it. */
const GETS_UP = { dive: { held: 1.1, missed: 1.7 }, leap: { held: 0.3, missed: 0.5 } };

/** Starts a dive or a leap, and ends one that came up empty. */
const lunge = (play: LivePlay, f: FielderNow, facts: PlayFact[]) => {
  const intent = play.intents[f.id] as FieldIntent | undefined;
  if (f.lunge) {
    if (play.tick < f.lunge.until) return;
    const { how } = f.lunge;
    land(play, f, "missed");
    facts.push({ type: "missed", by: f.id, how, tick: play.tick });
  } else if (intent?.do === "dive" || intent?.do === "leap") {
    if (play.tick < f.busyUntil || play.ball.mode === "held") return;
    f.lunge = { how: intent.do, until: play.tick + Math.round(LUNGE_LASTS[intent.do] * TICKS) };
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
const land = (play: LivePlay, f: FielderNow, how: "held" | "missed") => {
  if (!f.lunge) return;
  f.busyUntil = play.tick + Math.round(GETS_UP[f.lunge.how][how] * TICKS);
  [f.vx, f.vz] = [0, 0];
  endLunge(play, f);
};

/** How hard it was to get to this ball: ordinary effort leaves a moment to spare. */
const effortOf = (play: LivePlay, f: FielderNow, inAir: boolean): Effort => {
  if (f.lunge) return f.lunge.how;
  const flatOut = fromRest((play.tick - f.busyUntil) / TICKS, f.speed);
  // Everyone hurries to a ball on the ground; only a long way there makes it hard.
  return f.ran > (inAir ? 3 : 5.5) && f.ran > 0.9 * flatOut ? "running" : "routine";
};

const moveFielder = (play: LivePlay, f: FielderNow) => {
  if (play.tick < f.busyUntil && !f.lunge) {
    if (f.vx !== 0 || f.vz !== 0) moveToward(f, null);
    return;
  }
  const intent = play.intents[f.id];
  const to =
    intent?.do === "go" || intent?.do === "dive"
      ? intent.to
      : intent?.do === "cover"
        ? BAG_AT[intent.bag as Bag]
        : null;
  if (!to && f.vx === 0 && f.vz === 0) return;
  // Off the ground, nobody stops or turns.
  if (f.lunge && intent?.do !== "dive") drift(f);
  else moveToward(f, to);
  if (isSurelyIn(f.x, f.z)) return;
  [f.x, f.z] = insidePark([f.x, f.z]);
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
  // Standing on a bag, there is nothing to slow down from.
  const rests = intent !== "advance" && isOnBag(r.along) && !r.mustReturn;
  r.pace = rests ? 0 : nextPace(r, intent === "advance" ? 1 : intent === "retreat" ? -1 : 0);
  let to = r.along + r.pace / TICKS;
  if (r.pace > 0) {
    // Nobody may pass the runner in front.
    if (ahead) to = Math.max(r.along, Math.min(to, ahead.along - 0.5));
    const next = (r.touched + 1) as Bag;
    if (to < next * LEG) {
      // Held up behind someone, there is no running start to keep.
      r.pace = Math.min(r.pace, (to - r.along) * TICKS);
      r.along = to;
    }
    // Someone who has to go back can't get anywhere by coming to a stop.
    else if (r.mustReturn) r.pace = 0;
    else touch(play, r, next, facts);
    return;
  }
  if (r.pace < 0) {
    const bag = r.mustReturn ? r.from : r.touched;
    // Nor may anyone go back to a bag, or past a runner, that is behind them.
    const free = behind ? Math.max(bag * LEG, behind.along + 0.5) : bag * LEG;
    if (to < free) r.pace = 0;
    r.along = Math.min(r.along, Math.max(free, to));
    if (r.along === bag * LEG) {
      r.touched = bag;
      r.mustReturn = false;
      r.pace = 0;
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
    path: thrownPath(
      [f.x, f.z],
      at,
      f.arm * (1 + clamp(dice.normal("arm", play.throws), -2, 2) * 0.04),
      wild ? side * 3.2 : 0,
      play.tick,
    ),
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

const gather = (play: LivePlay, f: FielderNow, inAir: boolean, dice: Dice, facts: PlayFact[]) => {
  const thrown = play.ball.mode === "thrown";
  const effort =
    play.ball.mode === "batted" ? effortOf(play, f, inAir) : (f.lunge?.how ?? "routine");
  if (f.lunge) land(play, f, "held");
  else if (!thrown) {
    // Chasing a ball down means stopping and turning before a throw.
    const some = 1 + clamp(dice.normal("turn", f.spot), -1.8, 2) * 0.5;
    const settled = inAir && hypot(f.vx, f.vz) < 2;
    f.busyUntil = play.tick + Math.round(turnTime(f.spot, f.ran, settled) * some * TICKS);
  }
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

/** Will a fielder who has left the feet have a better chance at the ball a moment from now? */
const getsEasier = (play: LivePlay, f: FielderNow, path: BallPath, far: number): boolean => {
  if (!f.lunge || play.tick + 1 >= f.lunge.until) return false;
  if (path.leaves && play.tick + 1 >= path.leaves.tick) return false;
  const [now, next] = [ballAt(path, play.tick), ballAt(path, play.tick + 1)];
  const { reach, top } = lungeReach(f.lunge.how, [f.x, f.z]);
  if (next.height > top || next.landed !== now.landed) return false;
  const then = distance([f.x + f.vx / TICKS, f.z + f.vz / TICKS], [next.x, next.z]);
  // At full stretch, the glove waits for the ball to come as near as it will; over the fence, as low.
  if (far > REACH.standing.reach) return then < far;
  return top === REACH.fence.top && then < reach && next.height < now.height;
};

type Lunge = "dive" | "leap";
/** Chance that an average fielder doesn't come up with a ball at the end of a dive or a leap. */
const hardness = (f: FielderNow, how: Lunge, far: number, height: number, inAir: boolean) => {
  const { standing, dive } = REACH;
  const { top } = lungeReach(how, [f.x, f.z]);
  if (how === "leap") {
    const up = clamp((height - standing.top) / (top - standing.top), 0, 1);
    // There is time to set the feet at the fence, and none under a line drive.
    return (top === REACH.fence.top ? 0.15 : 0.3) + 0.5 * up;
  }
  const part = clamp((far - standing.reach) / (dive.reach - standing.reach), 0, 1);
  return inAir ? 0.25 + 0.5 * part : 0.3 + 0.45 * part;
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
  const batted = ball.mode === "batted";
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
      const limits = f.lunge
        ? lungeReach(f.lunge.how, [f.x, f.z])
        : f.spot === "P" && batted
          ? REACH.pitcher
          : REACH.standing;
      const reach = Math.max(limits.reach, ball.mode === "thrown" ? 1.5 : 0);
      // Under a glove held out flat, or over one held up.
      if (tick < f.busyUntil || at.height > limits.top || far >= reach || far >= least) continue;
      if (getsEasier(play, f, ball.path, far)) continue;
      least = far;
      near = f;
    }
  if (near) {
    const inAir = batted && !at.landed;
    const effort = effortOf(play, near, inAir);
    const { lunge: leaving } = near;
    if (batted && leaving) {
      const gets = dice.chance("lunge", near.spot, leaving.until);
      if (
        gets <
        (hands.hard[near.id] ?? 0) * hardness(near, leaving.how, least, at.height, inAir)
      ) {
        // Off the end of the glove, and on its way.
        land(play, near, "missed");
        facts.push({ type: "missed", by: near.id, how: leaving.how, tick });
        return;
      }
    }
    const slips =
      inAir && effort === "running"
        ? 0.07 * (hands.hard[near.id] ?? 0)
        : (hands.drop[near.id] ?? 0) * (inAir ? 0.25 : 1);
    if (!batted || dice.chance("glove", near.spot, play.errors.length) >= slips)
      return gather(play, near, inAir, dice, facts);
    mistake(play, near.id, "drop", inAir, effort, facts);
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
    if (held?.by !== f.id || play.tick < f.busyUntil) continue;
    const intent = play.intents[f.id];
    if (intent?.do !== "throw") continue;
    // No two throws leave the hand after quite the same time.
    const some = clamp(dice.normal("release", f.spot, play.throws), -2, 2);
    const wait = releaseTime(f.spot, play.throws > 0) * (1 + some * 0.1) * TICKS;
    if (play.tick - held.since >= wait) throwBall(play, f, intent.to, hands, dice, facts);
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
    r.pace = 0;
    last = r.touched;
  }
  facts.push({ type: "stopped", tick: play.tick });
  return true;
};
