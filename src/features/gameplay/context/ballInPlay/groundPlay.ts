import type { Strategy } from "../playerTypes";
import type { Fielder } from "./defense";
import { runningTime } from "./defense";
import type { BaseNumber } from "./field";
import { BASES, distanceToBase } from "./field";
import type { Point } from "./playMath";
import { clamp, distanceBetween } from "./playMath";
import type { PlayRng } from "./playRng";
import { rollBell } from "./playRng";
import {
  advancesOnGrounder,
  choosesInfieldThrow,
  choosesLeadForce,
  takesExtraBase,
} from "./policy";
import type { Effort } from "./pursuit";
import type { Runner, RunnerMove } from "./runners";
import { forcedBase, throwTime, timeToBase } from "./runners";

/** One throw and the runner it was meant to beat. */
export interface BasePlay {
  base: BaseNumber;
  /** Seconds the ball beat the runner by. Negative when the runner beat the ball. */
  margin: number;
}

export interface GroundPlayOptions {
  fielder: Fielder;
  spot: Point;
  /** When the fielder has control of the ball. */
  time: number;
  effort: Effort;
  runners: Runner[];
  batterSide: "R" | "L";
  outs: number;
  strategy: Strategy;
  rng: PlayRng;
}

export interface GroundPlay {
  kind: "out" | "double_play" | "fielders_choice" | "infield_hit";
  moves: RunnerMove[];
  /** The throws in order. Empty when the fielder had no play. */
  plays: BasePlay[];
  /** The fielder beat the runner to the bag alone, so there was no throw to go wild. */
  unassisted: boolean;
}

const TRANSFER_S: Record<Effort, number> = { routine: 0.8, running: 0.98, dive: 1.45, leap: 1.1 };
const PIVOT_S = 0.62;
const RELAY_FPS = 114;
const HOME_PLAY_RANGE_FT = 80;
const TAG_S = 0.3;

const timeToRunToBag = (fielder: Fielder, spot: Point, base: BaseNumber): number =>
  0.25 + runningTime(distanceToBase(spot, base) - 3, fielder.sprint);

/** Seconds from picking the ball up to an out at `base`: a throw, or a run to the bag. */
const timeToRetire = (
  fielder: Fielder,
  spot: Point,
  { base, transfer }: { base: BaseNumber; transfer: number },
): number =>
  Math.min(transfer + throwTime(fielder, spot, base), timeToRunToBag(fielder, spot, base));

/** An infielder has a ball that was not caught in the air. Who is out, and who moves up? */
export const resolveGroundPlay = ({
  fielder,
  spot,
  time,
  effort,
  runners,
  batterSide,
  outs,
  strategy,
  rng,
}: GroundPlayOptions): GroundPlay => {
  const throwRoll = rng(`throw:${fielder.position}`);
  // Planting to throw takes longer at the end of a long run.
  const ranFar = clamp(distanceBetween(fielder.spot, spot) / 100, 0, 0.4);
  const transfer = TRANSFER_S[effort] + rollBell(throwRoll) * 0.1 - fielder.glove * 0.002 + ranFar;
  const batter = runners.find((r) => r.from === 0)!;
  const batterTime = timeToBase(batter, 1, { batterSide }) + rollBell(rng("run:0")) * 0.08;
  const marginAt = (base: BaseNumber, runnerTime: number): number =>
    runnerTime - (time + timeToRetire(fielder, spot, { base, transfer }));
  const marginAtFirst = marginAt(1, batterTime);

  // Every runner who has to leave their base gives the defense a force.
  const forces = runners
    .filter((r) => r.from !== 0 && forcedBase(r, runners) !== null)
    .map((runner) => {
      const base = (runner.from + 1) as BaseNumber;
      const runnerTime = timeToBase(runner, base) + rollBell(rng(`run:${runner.from}`)) * 0.06;
      return { runner, base, margin: marginAt(base, runnerTime) };
    });

  const lead = choosesLeadForce(forces, {
    outs,
    closeToHome: distanceToBase(spot, 4) < HOME_PLAY_RANGE_FT,
  });

  let relayMargin = -1;
  if (lead && outs < 2) {
    const forceAt = time + timeToRetire(fielder, spot, { base: lead.base, transfer });
    const relay = distanceBetween(BASES[lead.base], BASES[1]) / RELAY_FPS;
    relayMargin = batterTime - (forceAt + PIVOT_S + rollBell(rng("pivot")) * 0.1 + relay);
  }

  const target = choosesInfieldThrow({
    outs,
    marginAtFirst,
    marginOnLead: lead ? lead.margin : null,
    doublePlayLikely: relayMargin > 0,
  });

  const forcedOut = target === "lead" && lead ? lead.runner : null;
  const isDoublePlay = forcedOut !== null && relayMargin > 0;
  const batterOut = target === "first" || isDoublePlay;
  const outsNow = outs + (forcedOut ? 1 : 0) + (batterOut ? 1 : 0);

  /** Unforced runners only go when the ball lets them. */
  const goesUnforced = (runner: Runner): boolean => {
    if (runner.from === 3) {
      const throwHome = time + transfer + throwTime(fielder, spot, 4) + TAG_S;
      const margin = throwHome - timeToBase(runner, 4);
      return outs === 2 || takesExtraBase({ margin, strategy, outs, base: 4 });
    }
    return advancesOnGrounder({ outs, ballX: spot.x, fieldedAt: time });
  };

  const moves: RunnerMove[] = [];
  let ahead = 5;
  for (const runner of [...runners].sort((a, b) => b.from - a.from)) {
    const { id, from } = runner;
    if (runner === forcedOut || (runner === batter && batterOut)) {
      moves.push({ id, from, to: "out" });
      continue;
    }
    const goes = forcedBase(runner, runners) !== null || goesUnforced(runner);
    const next = (from + 1) as BaseNumber;
    const to = goes && next < ahead ? next : (from as BaseNumber);
    // The third out is always a force or the batter, so nobody scores on it.
    const held = outsNow >= 3 ? (Math.max(from, 1) as BaseNumber) : to;
    moves.push({ id, from, to: held });
    ahead = to === 4 ? 5 : to;
  }

  const plays: BasePlay[] = [];
  if (forcedOut && lead) {
    plays.push({ base: lead.base, margin: lead.margin });
    if (outs < 2) plays.push({ base: 1, margin: relayMargin });
  } else {
    plays.push({ base: 1, margin: marginAtFirst });
  }

  let kind: GroundPlay["kind"] = "infield_hit";
  if (isDoublePlay) kind = "double_play";
  else if (forcedOut) kind = "fielders_choice";
  else if (batterOut) kind = "out";
  const firstOut = forcedOut && lead ? lead.base : 1;
  const unassisted =
    !isDoublePlay &&
    timeToRunToBag(fielder, spot, firstOut) <= transfer + throwTime(fielder, spot, firstOut);
  return { kind, moves, plays, unassisted };
};
