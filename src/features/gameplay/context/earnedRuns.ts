import type { State } from "./gameStateTypes";

type RunnerIds = [string | null, string | null, string | null];

/** Runners who were on base before a play and are gone after it. */
export const runnersGone = (before: RunnerIds, after: RunnerIds): string[] =>
  before.filter((id): id is string => id !== null && !after.includes(id));

export interface UnearnedRunsOptions {
  runs: number;
  scorerIds: string[];
  /** Outs made on this play, counting any an error cost. One may have ended the inning. */
  outsOnPlay?: number;
}

/**
 * How many of a play's runs do not count against the pitcher's earned run average.
 *
 * The scorer replays the inning without its errors. This keeps the two facts that
 * settle nearly every case: a batter who reached on an error never scores an
 * earned run, and once errors have cost the defense a third out, nothing from that
 * out on is earned. Call it with the state from before the play.
 */
export const countUnearnedRuns = (
  state: State,
  { runs, scorerIds, outsOnPlay = 0 }: UnearnedRunsOptions,
): number => {
  if (runs === 0) return 0;
  if (state.outs + (state.missedOuts ?? 0) + outsOnPlay >= 3) return runs;
  const tainted = state.unearnedRunnerIds ?? [];
  return Math.min(runs, scorerIds.filter((id) => tainted.includes(id)).length);
};

type UnearnedStatus = Pick<State, "unearnedRunnerIds" | "missedOutRunnerIds">;

export const unearnedStatusOf = (state: State): UnearnedStatus => ({
  unearnedRunnerIds: state.unearnedRunnerIds ?? [],
  missedOutRunnerIds: state.missedOutRunnerIds ?? [],
});

/**
 * Who is on base only because of an error, after a fielder's choice. A batter who
 * reaches while such a runner is forced out takes the runner's place in the books.
 */
export const passUnearnedStatus = (
  state: State,
  { forcedOutId, batterId }: { forcedOutId: string | null; batterId: string },
): UnearnedStatus => {
  const pass = (ids: string[]): string[] =>
    forcedOutId !== null && ids.includes(forcedOutId) ? [...ids, batterId] : ids;
  const { unearnedRunnerIds, missedOutRunnerIds } = unearnedStatusOf(state);
  return {
    unearnedRunnerIds: pass(unearnedRunnerIds),
    missedOutRunnerIds: pass(missedOutRunnerIds),
  };
};

/**
 * Missed outs still owed after runners were put out. An error lets a batter on who
 * should have been out, so once that runner is out the defense has its out back.
 * The runner placed on second in extra innings never cost an out, so gives none back.
 */
export const missedOutsAfter = (state: State, retiredIds: Array<string | null>): number => {
  const { missedOutRunnerIds } = unearnedStatusOf(state);
  const regained = retiredIds.filter((id) => id !== null && missedOutRunnerIds.includes(id)).length;
  return Math.max(0, (state.missedOuts ?? 0) - regained);
};

/** Forgets runners who have left the bases, so their next time on starts clean. */
export const pruneUnearnedRunners = (state: State): UnearnedStatus => {
  const onBase = (id: string): boolean => state.baseRunnerIds?.includes(id) ?? false;
  const { unearnedRunnerIds, missedOutRunnerIds } = unearnedStatusOf(state);
  return {
    unearnedRunnerIds: unearnedRunnerIds.filter(onBase),
    missedOutRunnerIds: missedOutRunnerIds.filter(onBase),
  };
};
