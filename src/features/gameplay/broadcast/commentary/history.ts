import type { BatterGameStatRecord, PitcherGameStatRecord } from "@storage/types";

export type PriorBatting = Pick<
  BatterGameStatRecord["batting"],
  "atBats" | "hits" | "homers" | "rbi" | "walks"
> & { gamesPlayed: number };
export type PriorPitching = Pick<
  PitcherGameStatRecord,
  "strikeoutsRecorded" | "walksAllowed" | "saves" | "earnedRuns" | "outsPitched"
> & { gamesPlayed: number };

export interface CommentaryHistory {
  gameId: string;
  batting: ReadonlyMap<string, PriorBatting>;
  pitching: ReadonlyMap<string, PriorPitching>;
}

/** A restored save may already have a completed-game row for this run.
 * Exclude that row exactly as the batting query excludes this game's ID. */
export function priorPitching(
  rows: readonly PitcherGameStatRecord[],
  id: string,
  gameId: string,
): PriorPitching | undefined {
  const totals = {
    gamesPlayed: 0,
    strikeoutsRecorded: 0,
    walksAllowed: 0,
    saves: 0,
    earnedRuns: 0,
    outsPitched: 0,
  };
  for (const row of rows) {
    if (row.gameId === gameId || row.playerId !== id) continue;
    totals.gamesPlayed++;
    totals.strikeoutsRecorded += row.strikeoutsRecorded;
    totals.walksAllowed += row.walksAllowed;
    totals.saves += row.saves;
    totals.earnedRuns += row.earnedRuns;
    totals.outsPitched += row.outsPitched;
  }
  return totals.gamesPlayed ? totals : undefined;
}
