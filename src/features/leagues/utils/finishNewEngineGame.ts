/**
 * The end of a league game that was watched or managed on the new engine. The game itself is on
 * the disk with its result, so when the app closes before all of this is done, it is done again
 * when the league pages open. Doing it twice changes nothing.
 */
import type { GameHistoryStore } from "@feat/careerStats/storage/gameHistoryStore";
import { buildGameStatRows } from "@feat/careerStats/utils/buildGameStatRows";
import { storedResult } from "@feat/careerStats/utils/countFinishedGames";
import type { EngineGameRecord } from "@feat/engineGames/storage/types";
import type { State } from "@feat/gameplay/context/index";
import { summarizeGame } from "@feat/gameplay/sim/summarizeGame";
import { withSeasonLock } from "@feat/league/utils/seasonLock";
import { clearSeasonGameProgress } from "@feat/leagues/storage/seasonGameProgress";
import { appLog } from "@shared/utils/logger";

import { type BallgameDb, getDb } from "@storage/db";
import { findStoredDocs } from "@storage/storedDocs";

import { applySeasonGameResult } from "./applySeasonGameResult";
import { commitSeasonGameStats } from "./commitSeasonGameStats";

type GameMeta = Parameters<typeof GameHistoryStore.replaceCompletedGame>[1];

/**
 * Counts the game: first the players' stats, because nobody comes back for them once the game has
 * a result, then the result, from which the season follows. Never call it inside `withSeasonLock`.
 */
export const countLeagueGame = async (
  seasonGameId: string,
  state: State,
  meta: GameMeta,
): Promise<void> => {
  const { statRows, pitcherRows } = buildGameStatRows(state, seasonGameId);
  await commitSeasonGameStats(seasonGameId, meta, statRows, pitcherRows);
  const db = await getDb();
  await withSeasonLock(() => applySeasonGameResult(db, seasonGameId, summarizeGame(state)));
  clearSeasonGameProgress(seasonGameId);
};

/** Finishes the league games that were over when the app closed, but not counted yet. */
export const countFinishedLeagueGames = async (
  db: BallgameDb,
  onlyGameId?: string,
): Promise<void> => {
  const over = await findStoredDocs<EngineGameRecord>(db.engineGames, { status: "final" });
  for (const game of over) {
    const { id, seasonGameId } = game;
    if (onlyGameId !== undefined && onlyGameId !== seasonGameId) continue;
    const { view } = game.body.app;
    if (seasonGameId === "" || !view?.gameOver) continue;
    try {
      await countLeagueGame(seasonGameId, view, storedResult(view, game));
      // Loads the new engine, which the pages around a game have no other use for.
      const { EngineGameStore } = await import("@feat/engineGames/storage/engineGameStore");
      await EngineGameStore.settle(id);
    } catch (err) {
      appLog.warn(`[finishNewEngineGame] could not count ${id}, which is tried again:`, err);
    }
  }
};
