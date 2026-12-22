import { Hit } from "@shared/constants/hitTypes";

import type { BattedBallType } from "../pitchSimulation";
import type { Strategy } from "../playerTypes";
import type { Fielder } from "./defense";
import { baseRunningTime } from "./defense";
import type { FieldPosition } from "./field";
import { isOutfielder, isWarningTrack } from "./field";
import type { BallFlight } from "./flight";
import { flyBall } from "./flight";
import type { BasePlay } from "./groundPlay";
import { resolveGroundPlay } from "./groundPlay";
import type { HitPitch, Launch } from "./launch";
import { launchBall } from "./launch";
import { clamp, distanceBetween } from "./playMath";
import type { PlayRng } from "./playRng";
import { createPlayRng, rollBell } from "./playRng";
import { looksToTagUp, takesExtraBase } from "./policy";
import type { Fielded } from "./pursuit";
import { pursueBall } from "./pursuit";
import type { Runner, RunnerMove } from "./runners";
import { advanceAll, advanceOneMore, advanceOnHit, forcedBase, throwTime } from "./runners";
import type { Weather } from "./weather";

export type ErrorKind = "bobble" | "throw" | "drop";

export type PlayOutcome =
  | "home_run"
  | "hit"
  | "fly_out"
  | "ground_out"
  | "double_play"
  | "fielders_choice"
  | "reached_on_error";

export interface PlayError {
  kind: ErrorKind;
  position: FieldPosition;
  playerId: string;
}

export interface BallInPlayInput {
  contact: BattedBallType;
  batter: Runner;
  batterSide: "R" | "L";
  batterPowerMod: number;
  pitcherVelocityMod: number;
  strategy: Strategy;
  pitch?: HitPitch;
  outs: number;
  /** Runners on base, in any order. */
  runners: Runner[];
  defense: Fielder[];
  weather: Weather;
  playSeed: number;
}

/** Everything a ball in play decides. Applying it to the game takes no more dice. */
export interface PlayResult {
  outcome: PlayOutcome;
  /** Set when the batter is credited with a hit. */
  hit: Hit | null;
  /** Every runner and then the batter, lead runner first. */
  moves: RunnerMove[];
  outsRecorded: number;
  rbi: number;
  isSacFly: boolean;
  infieldFly: boolean;
  groundRule: boolean;
  /** Set when a fielder is charged with an error. */
  error: PlayError | null;
  /** Start bases of runners who scored only because of the error. */
  unearnedFrom: number[];
  /** Outs the defense would have had without the error. */
  outsLost: number;
  playSeed: number;
  launch: Launch;
  flight: BallFlight;
  /** Null when the ball left the park. */
  fielded: Fielded | null;
  plays: BasePlay[];
}

const HIT_BY_BASE: Record<1 | 2 | 3 | 4, Hit> = {
  1: Hit.Single,
  2: Hit.Double,
  3: Hit.Triple,
  4: Hit.Homerun,
};

/** Chances on a routine play by an average glove. */
const BOBBLE_CHANCE = 0.022;
const WILD_THROW_CHANCE = 0.016;
const DROP_CHANCE = 0.006;
const OUTFIELD_MISPLAY_CHANCE = 0.025;
const WILD_THROW_EXTRA_BASE_CHANCE = 0.5;

const ERROR_RISK: Record<FieldPosition, number> = {
  P: 1.5,
  C: 1.5,
  "1B": 0.8,
  "2B": 0.85,
  "3B": 1.4,
  SS: 1.1,
  LF: 1.1,
  CF: 0.8,
  RF: 1.1,
};

const TAG_S = 0.35;

const GROUND_RULE_CHANCE = 0.08;

const errorChance = (base: number, { position, glove }: Fielder): number =>
  base * ERROR_RISK[position] * Math.max(0.3, 1 - glove * 0.07);

type PlayCore = Pick<
  PlayResult,
  "outcome" | "hit" | "moves" | "isSacFly" | "infieldFly" | "groundRule" | "error" | "plays"
>;

const plain: Omit<PlayCore, "outcome" | "moves"> = {
  hit: null,
  isSacFly: false,
  infieldFly: false,
  groundRule: false,
  error: null,
  plays: [],
};

const countOuts = (moves: RunnerMove[]): number => moves.filter((m) => m.to === "out").length;
const scorers = (moves: RunnerMove[]): number[] =>
  moves.filter((m) => m.to === 4).map((m) => m.from);

interface PlayContext {
  input: BallInPlayInput;
  launch: Launch;
  flight: BallFlight;
  fielded: Fielded;
  everyone: Runner[];
  rng: PlayRng;
}

const chargeTo = ({ position, playerId }: Fielder, kind: ErrorKind): PlayError => ({
  kind,
  position,
  playerId,
});

/** A ball that got down where only an outfielder, or a long run, could reach it. */
const playHit = (
  { input, flight, fielded, everyone, rng }: PlayContext,
  { withErrors, pickupDelay = 0 }: { withErrors: boolean; pickupDelay?: number },
): PlayCore => {
  const { fielder, spot, time } = fielded;
  // Chasing a ball down means stopping and turning before the throw.
  const chased = clamp(distanceBetween(fielder.spot, spot) / 60, 0, 1);
  const turn = chased * Math.max(0.4, 1.5 + rollBell(rng(`pickup:${fielder.position}`)) * 0.6);
  const release = 0.9 + turn + (flight.hitsWall ? 0.8 : 0) + pickupDelay;
  const moves = advanceOnHit({
    runners: everyone,
    batterSide: input.batterSide,
    fielder,
    spot,
    releaseTime: time + release,
    strategy: input.strategy,
    outs: input.outs,
    hesitation: input.outs < 2 && flight.hangTime > 1.2 ? 0.7 : 0,
  });
  const batterMove = moves[moves.length - 1];
  const hit = HIT_BY_BASE[batterMove.to as 1 | 2 | 3 | 4];
  const misplayed =
    withErrors &&
    pickupDelay === 0 &&
    isOutfielder(fielder.position) &&
    batterMove.to !== 4 &&
    rng(`error:${fielder.position}`)() < errorChance(OUTFIELD_MISPLAY_CHANCE, fielder);
  return {
    ...plain,
    outcome: "hit",
    hit,
    moves: misplayed ? advanceOneMore(moves) : moves,
    error: misplayed ? chargeTo(fielder, "bobble") : null,
  };
};

const playFlyOut = ({ input, flight, fielded, everyone }: PlayContext): PlayCore => {
  const { fielder, spot, time, effort } = fielded;
  const release = time + 0.8 + (effort === "routine" ? 0 : effort === "running" ? 0.25 : 0.9);
  const moves: RunnerMove[] = [];
  let ahead = 5;
  for (const runner of [...everyone].sort((a, b) => b.from - a.from)) {
    const { id, from } = runner;
    if (from === 0) {
      moves.push({ id, from, to: "out" });
      continue;
    }
    let to = from as 1 | 2 | 3 | 4;
    const next = (from + 1) as 2 | 3 | 4;
    // From the bag, once the ball is caught.
    const caughtByOutfielder = isOutfielder(fielder.position);
    if (next < ahead && looksToTagUp({ from, outs: input.outs, caughtByOutfielder })) {
      const arrival = time + baseRunningTime(88, runner.sprint);
      const margin = release + throwTime(fielder, spot, next) + TAG_S - arrival;
      if (takesExtraBase({ margin, strategy: input.strategy, outs: input.outs, base: next })) {
        to = next;
      }
    }
    moves.push({ id, from, to });
    ahead = to === 4 ? 5 : to;
  }
  const onBase = (base: number) => input.runners.some((r) => r.from === base);
  return {
    ...plain,
    outcome: "fly_out",
    moves,
    isSacFly: moves.some((m) => m.to === 4),
    infieldFly:
      input.outs < 2 &&
      onBase(1) &&
      onBase(2) &&
      !isOutfielder(fielder.position) &&
      effort === "routine" &&
      flight.hangTime > 2.4,
  };
};

const playGrounder = (context: PlayContext, withErrors: boolean): PlayCore => {
  const { input, fielded, everyone, rng } = context;
  const { fielder, spot, time, effort } = fielded;
  const playFrom = (controlTime: number) =>
    resolveGroundPlay({
      fielder,
      spot,
      time: controlTime,
      effort,
      runners: everyone,
      batterSide: input.batterSide,
      outs: input.outs,
      strategy: input.strategy,
      rng,
    });
  const clean = playFrom(time);
  const asPlay = ({ kind, moves, plays }: typeof clean): PlayCore => ({
    ...plain,
    outcome: kind === "infield_hit" ? "hit" : kind === "out" ? "ground_out" : kind,
    hit: kind === "infield_hit" ? Hit.Single : null,
    moves,
    plays,
  });
  if (!withErrors || clean.kind === "infield_hit") return asPlay(clean);

  const roll = rng(`error:${fielder.position}`);
  if (roll() < errorChance(effort === "routine" ? BOBBLE_CHANCE : BOBBLE_CHANCE * 1.4, fielder)) {
    const late = playFrom(time + 0.8 + roll() * 1.4);
    if (late.kind !== "infield_hit") return asPlay(late);
    // Everyone is safe. It is an error only if ordinary effort gets the out.
    if (effort !== "routine") return asPlay(late);
    return {
      ...asPlay(late),
      outcome: "reached_on_error",
      hit: null,
      error: chargeTo(fielder, "bobble"),
    };
  }

  const hurry = effort === "routine" ? 1 : 1.6;
  if (!clean.unassisted && roll() < errorChance(WILD_THROW_CHANCE * hurry, fielder)) {
    const safe = everyone.map((runner): RunnerMove => {
      const held = clean.moves.find((m) => m.from === runner.from)!;
      const movesUp =
        forcedBase(runner, everyone) !== null || held.to !== runner.from || input.outs === 2;
      const to = (movesUp ? runner.from + 1 : runner.from) as RunnerMove["to"];
      return { id: runner.id, from: runner.from, to };
    });
    const leadFirst = safe.sort((a, b) => b.from - a.from);
    return {
      ...plain,
      outcome: "reached_on_error",
      moves: roll() < WILD_THROW_EXTRA_BASE_CHANCE ? advanceOneMore(leadFirst) : leadFirst,
      error: chargeTo(fielder, "throw"),
      plays: [],
    };
  }
  return asPlay(clean);
};

const playOut = (context: PlayContext, withErrors: boolean): PlayCore => {
  const { fielded, input, launch, flight, rng } = context;
  const { fielder, caught, effort } = fielded;
  if (caught) {
    const flyOut = playFlyOut(context);
    const dropped =
      withErrors &&
      effort === "routine" &&
      !flyOut.infieldFly &&
      rng(`error:${fielder.position}`)() < errorChance(DROP_CHANCE, fielder);
    if (!dropped) return flyOut;
    const safe = playHit(context, { withErrors: false, pickupDelay: 1.2 });
    return {
      ...safe,
      outcome: "reached_on_error",
      hit: null,
      isSacFly: flyOut.isSacFly && safe.moves.some((m) => m.from === 3 && m.to === 4),
      error: chargeTo(fielder, "drop"),
    };
  }
  if (!isOutfielder(fielder.position)) return playGrounder(context, withErrors);

  // Only a ball nobody cut off before the warning track can hop the wall.
  const pickedUpAt = Math.sqrt(fielded.spot.x * fielded.spot.x + fielded.spot.y * fielded.spot.y);
  const canHop = !flight.hitsWall && isWarningTrack(launch.angle, pickedUpAt);
  if (canHop && rng("ground-rule")() < GROUND_RULE_CHANCE) {
    return {
      ...plain,
      outcome: "hit",
      hit: Hit.Double,
      moves: advanceAll([...input.runners, input.batter], 2),
      groundRule: true,
    };
  }
  return playHit(context, { withErrors });
};

/**
 * Plays out one batted ball: where it goes, who gets to it, whether they catch it,
 * and who is safe. Pure: the same input always gives the same play.
 */
export const resolveBallInPlay = (input: BallInPlayInput): PlayResult => {
  const rng = createPlayRng(input.playSeed);
  const launch = launchBall(input, rng("launch"));
  const flight = flyBall(launch, input.weather);
  const everyone = [...input.runners, input.batter];

  if (flight.clearsWall) {
    const moves = advanceAll(everyone, 4);
    return {
      ...plain,
      outcome: "home_run",
      hit: Hit.Homerun,
      moves,
      outsRecorded: 0,
      rbi: moves.length,
      unearnedFrom: [],
      outsLost: 0,
      playSeed: input.playSeed,
      launch,
      flight,
      fielded: null,
      plays: [],
    };
  }

  const fielded = pursueBall({
    flight,
    defense: input.defense,
    outs: input.outs,
    runnersOn: input.runners.length > 0,
    rng,
  });
  const context: PlayContext = { input, launch, flight, fielded, everyone, rng };
  const play = playOut(context, true);
  // What the scorer compares an error with: the same play, made cleanly.
  const clean = play.error ? playOut(context, false) : play;

  const cleanScorers = scorers(clean.moves);
  const earnedScorers = scorers(play.moves).filter((from) => cleanScorers.includes(from));
  const outsRecorded = countOuts(play.moves);
  return {
    ...play,
    outsRecorded,
    rbi: clean.outcome === "double_play" ? 0 : earnedScorers.length,
    unearnedFrom: scorers(play.moves).filter((from) => !cleanScorers.includes(from)),
    outsLost: play.error && outsRecorded === 0 && countOuts(clean.moves) > 0 ? 1 : 0,
    playSeed: input.playSeed,
    launch,
    flight,
    fielded,
  };
};
