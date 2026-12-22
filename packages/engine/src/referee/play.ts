import type {
  Bag,
  BallPath,
  FielderNow,
  LivePlay,
  PlayerId,
  RunIntent,
  RunnerNow,
} from "../contract";
import { releaseTime } from "../people";
import { BAG_AT, ballAt, distance, isOnBag, LEG, loosePath, thrownPath, TICKS } from "../physics";
import type { Dice } from "../random";
import { caughtFly, forcedTo, outsNow, running } from "./live";

/** Facts of a play that screens, records and the scorer read afterwards. */
export type PlayFact =
  | { type: "fielded"; by: PlayerId; inAir: boolean; tick: number }
  | { type: "misplayed"; by: PlayerId; how: "drop" | "throw"; tick: number }
  | { type: "threw"; by: PlayerId; to: Bag; tick: number }
  | { type: "touched"; runner: PlayerId; bag: Bag; tick: number }
  | { type: "out"; out: LivePlay["outs"][number] }
  | { type: "ballOver"; how: "fence" | "bounce"; tick: number }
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

const moveFielder = (play: LivePlay, f: FielderNow) => {
  const intent = play.intents[f.id];
  if (!intent || play.tick < f.busyUntil) return;
  const to = intent.do === "go" ? intent.to : intent.do === "cover" ? BAG_AT[intent.bag] : null;
  if (!to) return;
  const far = distance([f.x, f.z], to);
  const step = f.speed * STEP;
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
  facts: PlayFact[],
) => {
  if (play.tick < r.starts) return;
  const intent = (play.intents[r.id] as RunIntent | undefined)?.do ?? "hold";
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
    r.along = Math.max(bag * LEG, r.along - step);
    if (r.along === bag * LEG) {
      r.touched = bag;
      r.mustReturn = false;
    }
  }
};

const release = (play: LivePlay, path: BallPath) => {
  play.ball = { mode: "loose", path };
};

const throwBall = (
  play: LivePlay,
  f: FielderNow,
  to: Bag,
  hands: Hands,
  dice: Dice,
  facts: PlayFact[],
) => {
  play.throws++;
  const wild = dice.chance("wild", play.throws, f.spot) < (hands.wild[f.id] ?? 0);
  const side = dice.chance("wildSide", play.throws) < 0.5 ? -1 : 1;
  play.ball = {
    mode: "thrown",
    path: thrownPath([f.x, f.z], BAG_AT[to], f.arm, wild ? side * 3.2 : 0, play.tick),
    to,
    wild,
  };
  f.busyUntil = play.tick + 20;
  facts.push({ type: "threw", by: f.id, to, tick: play.tick });
};

const mistake = (play: LivePlay, by: PlayerId, how: "drop" | "throw", facts: PlayFact[]) => {
  play.errors.push({ id: by, tick: play.tick });
  play.firstUp ??= by;
  facts.push({ type: "misplayed", by, how, tick: play.tick });
};

const gather = (play: LivePlay, f: FielderNow, inAir: boolean, facts: PlayFact[]) => {
  play.ball = { mode: "held", by: f.id, since: play.tick };
  play.handled.push(f.id);
  play.firstUp ??= f.id;
  facts.push({ type: "fielded", by: f.id, inAir, tick: play.tick });
  if (!inAir) return;
  caughtFly(play);
  const batter = play.runners.find((r) => r.from === 0);
  if (batter && batter.done === null) putOut(play, { id: batter.id, how: "caught" }, facts);
};

const putOut = (
  play: LivePlay,
  out: Pick<LivePlay["outs"][number], "id" | "how">,
  facts: PlayFact[],
) => {
  const runner = play.runners.find((r) => r.id === out.id)!;
  runner.done = "out";
  const made = { ...out, credit: [...play.handled], tick: play.tick };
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
    for (const r of running(play)) {
      const last = leaves.how === "fence" ? 4 : Math.min(4, r.from + 2);
      while (r.touched < last) touch(play, r, (r.touched + 1) as Bag, facts);
    }
    return;
  }
  const gone = tick - ball.path.startTick;
  if (gone < 6) return;
  let near: FielderNow | null = null;
  let least = ball.mode === "thrown" ? 1.5 : GLOVE;
  // Nobody cuts off a throw on its way to a bag.
  const there =
    ball.mode !== "thrown" ||
    distance([at.x, at.z], BAG_AT[ball.to]) < 4 ||
    gone > ball.path.hang * TICKS;
  if (at.height <= 2.6 && there)
    for (const f of play.fielders) {
      const far = distance([f.x, f.z], [at.x, at.z]);
      if (tick >= f.busyUntil && far < least) {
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
    mistake(play, near.id, "drop", facts);
    near.busyUntil = tick + 40;
    const angle = dice.chance("bobble", play.errors.length) * 6.283;
    release(play, { ...loosePath(angle, 2 + 3 * dice.chance("kick"), tick), from: [at.x, at.z] });
    return;
  }
  if (ball.mode === "thrown" && gone > ball.path.hang * TICKS + 5) {
    const thrower = play.handled[play.handled.length - 1];
    if (ball.wild && thrower) mistake(play, thrower, "throw", facts);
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
    moveFielder(play, f);
    const intent = play.intents[f.id];
    const wait = releaseTime(f.spot) * TICKS;
    if (held?.by === f.id && intent?.do === "throw" && play.tick - held.since >= wait)
      throwBall(play, f, intent.bag, hands, dice, facts);
  }
  const runners = running(play);
  runners.forEach((r, i) => moveRunner(play, r, runners[i - 1], facts));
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
      (r) => isOnBag(r.along) && !forcedTo(play, r) && play.intents[r.id]?.do !== "advance",
    );
  play.quiet = settled ? play.quiet + 1 : 0;
  return facts.length > before;
};

/** True once nothing more can happen. A play that ran far too long sends runners to their bags. */
export const isPlayOver = (play: LivePlay, facts: PlayFact[]): boolean => {
  if (play.over || outsIn(play) >= 3 || play.quiet >= 10) return true;
  if (play.tick < LONGEST) return false;
  for (const r of running(play)) {
    if (r.touched === 0) r.touched = 1;
    r.along = r.touched * LEG;
    r.mustReturn = false;
  }
  facts.push({ type: "stopped", tick: play.tick });
  return true;
};
