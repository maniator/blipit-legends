import type { State } from "./gameStateTypes";

type RunnerIds = [string | null, string | null, string | null];

/** Runners who were on base before a play and are gone after it. */
export const runnersGone = (before: RunnerIds, after: RunnerIds): string[] =>
  before.filter((id): id is string => id !== null && !after.includes(id));

/**
 * How many of a play's runs do not count against the pitcher's earned run average.
 *
 * The scorer replays the inning without its errors. This keeps the two facts that
 * settle nearly every case: a batter who reached on an error never scores an
 * earned run, and once errors have cost the defense a third out, nothing after
 * that is earned. Call it with the state from before the play.
 */
export const countUnearnedRuns = (
  state: State,
  { runs, scorerIds }: { runs: number; scorerIds: string[] },
): number => {
  if (runs === 0) return 0;
  if (state.outs + (state.missedOuts ?? 0) >= 3) return runs;
  const tainted = state.unearnedRunnerIds ?? [];
  return Math.min(runs, scorerIds.filter((id) => tainted.includes(id)).length);
};
