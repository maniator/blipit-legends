import type { SeasonGameRecord } from "@feat/league/storage/types";
import { readStored } from "@feat/league/utils/seasonLock";
import { keptLeagueGame } from "@feat/leagues/storage/keptLeagueGame";
import { appLog } from "@shared/utils/logger";

import { getDb } from "@storage/db";

export const replayQuestion = (count: number): string =>
  count === 1
    ? "You left a league game partway. Simulating plays it again from the start. Continue?"
    : `You left ${count} league games partway. Simulating plays them again from the start. Continue?`;

/**
 * Asks before a day is simulated that has games the player left partway.
 *
 * @param userSeasonTeamId - The team the player manages, whose games are not simulated.
 * @returns False when the player would rather finish them first.
 */
export const mayReplayLeftGames = async (
  seasonId: string,
  userSeasonTeamId: string | null,
): Promise<boolean> => {
  try {
    const games = await readStored<SeasonGameRecord>((await getDb()).seasonGames, { seasonId });
    const left = games.filter(
      ({ id, status, homeSeasonTeamId, awaySeasonTeamId }) =>
        status !== "completed" &&
        homeSeasonTeamId !== userSeasonTeamId &&
        awaySeasonTeamId !== userSeasonTeamId &&
        keptLeagueGame(id) !== null,
    );
    return left.length === 0 || window.confirm(replayQuestion(left.length));
  } catch (err) {
    // Simulating reads the same games and reports what is wrong.
    appLog.warn("[leftGames] could not look for games that were left:", err);
    return true;
  }
};
