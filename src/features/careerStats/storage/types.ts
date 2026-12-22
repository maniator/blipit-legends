import type {
  BatterGameStatRecord,
  CompletedGameRecord,
  PitcherGameStatRecord,
} from "@blipit/league";

export type {
  BatterGameStatRecord,
  BattingLeader,
  CompletedGameRecord,
  PitcherGameStatRecord,
  PitchingLeader,
  TeamCareerBattingStatsRow,
  TeamCareerPitchingStatsRow,
  TeamCareerSummary,
} from "@blipit/league";

/** Portable signed export format for completed-game history. */
export interface ExportedGameHistory {
  type: "gameHistory";
  formatVersion: 1;
  exportedAt: string;
  payload: {
    games: CompletedGameRecord[];
    playerGameStats: BatterGameStatRecord[];
    pitcherGameStats: PitcherGameStatRecord[];
    /** Team IDs referenced by stats rows — must exist locally for import to succeed. */
    requiredTeamIds: string[];
  };
  /** FNV-1a 32-bit signature of GAME_HISTORY_EXPORT_KEY + JSON.stringify(payload) */
  sig: string;
}

/** Summary returned after importing a game history bundle. */
export interface ImportGameHistoryResult {
  gamesCreated: number;
  gamesSkipped: number;
  statsCreated: number;
  statsSkipped: number;
  pitcherStatsCreated: number;
  pitcherStatsSkipped: number;
}
