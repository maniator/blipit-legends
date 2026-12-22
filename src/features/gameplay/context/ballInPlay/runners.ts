import type { Strategy } from "../playerTypes";
import type { Fielder } from "./defense";
import { baseRunningTime } from "./defense";
import type { BaseNumber } from "./field";
import { distanceToBase } from "./field";
import type { Point } from "./playMath";
import { takesExtraBase } from "./policy";

/** 0 is the batter. 1 to 3 are the bases held when the ball was hit. */
export type StartBase = 0 | 1 | 2 | 3;

export interface Runner {
  id: string | null;
  from: StartBase;
  sprint: number;
}

export interface RunnerMove {
  id: string | null;
  from: StartBase;
  /** 4 is a run. A runner who holds has `to` equal to `from`. */
  to: BaseNumber | "out";
}

const BASE_PATH_FT = 90;
const LEAD_FT: Record<StartBase, number> = { 0: 0, 1: 18, 2: 20, 3: 14 };
const TURN_S = 0.15;
const LEFTY_HEAD_START_S = 0.1;

/** Seconds from contact until a runner reaches `base`. */
export const timeToBase = (
  runner: Runner,
  base: BaseNumber,
  { batterSide = "R", hesitation = 0 }: { batterSide?: "R" | "L"; hesitation?: number } = {},
): number => {
  const legs = base - runner.from;
  const run = baseRunningTime(legs * BASE_PATH_FT - LEAD_FT[runner.from], runner.sprint);
  const turns = (legs - 1) * TURN_S;
  if (runner.from === 0) {
    return run + turns + 0.36 - (batterSide === "L" ? LEFTY_HEAD_START_S : 0);
  }
  return run + turns + 0.15 + hesitation;
};

const LONG_THROW_FT = 250;

/** Seconds for a thrown ball to reach a base. */
export const throwTime = (fielder: Fielder, from: Point, base: BaseNumber): number => {
  const distance = distanceToBase(from, base);
  // Long throws lose speed or go through a cutoff man.
  return distance / fielder.arm + (distance > LONG_THROW_FT ? 0.35 : 0);
};

export interface AdvanceOptions {
  runners: Runner[];
  batterSide: "R" | "L";
  /** Who throws, from where, and when the ball leaves the hand. */
  fielder: Fielder;
  spot: Point;
  releaseTime: number;
  strategy: Strategy;
  outs: number;
  /** Seconds the runners wait to see whether the ball is caught. */
  hesitation: number;
}

/** The next base a runner has to vacate for, given who is behind them. */
const forcedBase = (runner: Runner, runners: Runner[]): BaseNumber | null => {
  if (runner.from === 0) return 1;
  for (let base = 1; base < runner.from; base++) {
    if (!runners.some((r) => r.from === base)) return null;
  }
  return (runner.from + 1) as BaseNumber;
};

/**
 * Everyone runs on a ball that gets down in the outfield. Each runner takes every
 * base they are sure to reach ahead of the throw, without passing the runner in
 * front. `runners` includes the batter.
 */
export const advanceOnHit = ({
  runners,
  batterSide,
  fielder,
  spot,
  releaseTime,
  strategy,
  outs,
  hesitation,
}: AdvanceOptions): RunnerMove[] => {
  const leadFirst = [...runners].sort((a, b) => b.from - a.from);
  const moves: RunnerMove[] = [];
  let limit = 5;
  for (const runner of leadFirst) {
    // Any ball that falls in the outfield moves everyone up at least one base.
    let to = (forcedBase(runner, runners) ?? runner.from + 1) as BaseNumber;
    while (to < 4 && to + 1 < limit) {
      const next = (to + 1) as BaseNumber;
      const margin =
        releaseTime +
        throwTime(fielder, spot, next) -
        timeToBase(runner, next, { batterSide, hesitation });
      if (!takesExtraBase({ margin, strategy, outs, base: next })) break;
      to = next;
    }
    moves.push({ id: runner.id, from: runner.from, to });
    limit = to === 4 ? 5 : to;
  }
  return moves;
};

/** Moves every runner the same number of bases, as on a home run or a ground-rule double. */
export const advanceAll = (runners: Runner[], bases: number): RunnerMove[] =>
  [...runners]
    .sort((a, b) => b.from - a.from)
    .map(({ id, from }) => ({ id, from, to: Math.min(4, from + bases) as BaseNumber }));

/** Runners who are still on after a play each take one more base, when a ball gets away. */
export const advanceOneMore = (moves: RunnerMove[]): RunnerMove[] =>
  moves.map((move) =>
    move.to === "out" || move.to === 4 ? move : { ...move, to: (move.to + 1) as BaseNumber },
  );

export { forcedBase };
