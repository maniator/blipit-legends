import { formatAVG, formatERA } from "@feat/careerStats/hooks/careerStatsShared";
import {
  MIN_AB_FOR_AVG_LEADER,
  MIN_OUTS_FOR_ERA_LEADER,
} from "@feat/careerStats/storage/gameHistoryStore";

import type { BatterGameStatRecord, PitcherGameStatRecord } from "@storage/types";

/** Career numbers as text, by player id. Players without enough of a record are left out. */
export interface CareerBook {
  batters: Readonly<Record<string, string>>;
  pitchers: Readonly<Record<string, string>>;
}

export const NO_CAREERS: CareerBook = { batters: {}, pitchers: {} };

/** "Career .284, 12 HR, 31 RBI", or null while an average would mean little. */
export const careerBatting = (
  totals: Pick<BatterGameStatRecord["batting"], "atBats" | "hits" | "homers" | "rbi">,
): string | null =>
  totals.atBats < MIN_AB_FOR_AVG_LEADER
    ? null
    : `Career ${formatAVG(totals.hits, totals.atBats)}, ${totals.homers} HR, ${totals.rbi} RBI`;

/** "Career 3.21 ERA" over the given games, or null for a short record. */
export const careerPitching = (
  games: readonly Pick<PitcherGameStatRecord, "outsPitched" | "earnedRuns">[],
): string | null => {
  const outs = games.reduce((total, game) => total + game.outsPitched, 0);
  const runs = games.reduce((total, game) => total + game.earnedRuns, 0);
  return outs < MIN_OUTS_FOR_ERA_LEADER ? null : `Career ${formatERA(runs, outs)} ERA`;
};
