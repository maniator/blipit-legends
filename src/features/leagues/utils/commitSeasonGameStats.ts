import { GameHistoryStore } from "@feat/careerStats/storage/gameHistoryStore";
import type { SeasonGameRecord, SeasonRecord } from "@feat/league/storage/types";
import { readStored, withSeasonLock } from "@feat/league/utils/seasonLock";

import { getDb } from "@storage/db";

/**
 * Stores the career stats of a watched or managed season game, unless another run of the game
 * already counts for the season (it was played in another tab meanwhile), or the season was
 * abandoned before the game ended. The stats would then disagree with the standings.
 */
export const commitSeasonGameStats = (
  ...args: Parameters<typeof GameHistoryStore.replaceCompletedGame>
): Promise<void> =>
  withSeasonLock(async () => {
    const [seasonGameId, { homeScore, awayScore, innings }] = args;
    const db = await getDb();
    const [game] = await readStored<SeasonGameRecord>(db.seasonGames, { id: seasonGameId });
    const result = game?.status === "completed" ? game.boxscore : null;
    const anotherRunCounts =
      result &&
      (result.homeScore !== homeScore ||
        result.awayScore !== awayScore ||
        result.innings !== innings);
    if (anotherRunCounts) return;
    if (game && !result) {
      const [season] = await readStored<SeasonRecord>(db.seasons, { id: game.seasonId });
      if (season?.status === "abandoned") return;
    }
    await GameHistoryStore.replaceCompletedGame(...args);
  });
