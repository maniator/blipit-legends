import { computePitcherGameStats } from "@feat/careerStats/utils/computePitcherGameStats";
import type { State } from "@feat/gameplay/context/index";
import { computeBattingStatsFromLogs } from "@shared/utils/stats/computeBattingStatsFromLogs";

import type { BatterGameStatRecord, PitcherGameStatRecord } from "@storage/types";

export type BatterStatRow = Omit<BatterGameStatRecord, "id" | "schemaVersion" | "createdAt">;
export type PitcherStatRow = Omit<PitcherGameStatRecord, "id" | "schemaVersion" | "createdAt">;

export interface GameStatRows {
  statRows: BatterStatRow[];
  pitcherRows: PitcherStatRow[];
}

/** Builds the career stat rows of every batter and pitcher in a finished game. */
export const buildGameStatRows = (state: State, gameId: string): GameStatRows => {
  const statRows: BatterStatRow[] = [];

  for (const teamIdx of [0, 1] as const) {
    const teamId = state.teams[teamIdx];
    const opponentTeamId = state.teams[teamIdx === 0 ? 1 : 0];
    const teamStats = computeBattingStatsFromLogs(
      teamIdx,
      state.playLog,
      state.strikeoutLog,
      state.outLog,
    );
    // Lineup order is set from PlayerRecord.id values.
    const order = state.lineupOrder[teamIdx];

    for (const [playerId, batting] of Object.entries(teamStats)) {
      // Name comes from playerOverrides (nickname set at game-start from PlayerRecord.name).
      const slotIdx = order.indexOf(playerId);
      const nameAtGameTime =
        state.playerOverrides[teamIdx][playerId]?.nickname?.trim() ||
        (slotIdx >= 0 ? `Batter ${slotIdx + 1}` : playerId);

      statRows.push({
        gameId,
        teamId,
        opponentTeamId,
        playerId,
        nameAtGameTime,
        role: "batter",
        batting,
      });
    }
  }

  const pitcherRows = computePitcherGameStats(
    state.pitcherGameLog ?? [[], []],
    state.score,
    state.officialScore?.winnerId,
  ).map(
    ({ teamIdx, result }): PitcherStatRow => ({
      gameId,
      teamId: state.teams[teamIdx],
      opponentTeamId: state.teams[teamIdx === 0 ? 1 : 0],
      playerId: result.pitcherId,
      nameAtGameTime:
        state.playerOverrides[teamIdx][result.pitcherId]?.nickname?.trim() || result.pitcherId,
      outsPitched: result.outsPitched,
      battersFaced: result.battersFaced,
      pitchesThrown: result.pitchesThrown,
      hitsAllowed: result.hitsAllowed,
      walksAllowed: result.walksAllowed,
      strikeoutsRecorded: result.strikeoutsRecorded,
      homersAllowed: result.homersAllowed,
      runsAllowed: result.runsAllowed,
      earnedRuns: result.earnedRuns,
      saves: result.saves,
      holds: result.holds,
      blownSaves: result.blownSaves,
    }),
  );

  return { statRows, pitcherRows };
};
