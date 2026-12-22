/**
 * The end of a league game that was watched or managed on the new engine. The game itself is on
 * the disk with its result, so when the app closes before all of this is done, it is done again
 * when the league pages open. Doing it twice changes nothing.
 */
import {
  type GameHistoryStore,
  NEW_ENGINE_HISTORY_VERSION,
} from "@feat/careerStats/storage/gameHistoryStore";
import { buildGameStatRows } from "@feat/careerStats/utils/buildGameStatRows";
import type { EngineGameRecord } from "@feat/engineGames/storage/types";
import type { State } from "@feat/gameplay/context/index";
import { countInnings, summarizeGame } from "@feat/gameplay/sim/summarizeGame";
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
export const countFinishedLeagueGames = async (db: BallgameDb): Promise<void> => {
  const over = await findStoredDocs<EngineGameRecord>(db.engineGames, { status: "final" });
  for (const { id, seasonGameId, updated, body } of over) {
    const { view, seed } = body.app;
    if (seasonGameId === "" || !view?.gameOver) continue;
    try {
      await countLeagueGame(seasonGameId, view, {
        playedAt: updated,
        seed: seed ?? "",
        rngState: null,
        homeTeamId: view.teams[1],
        awayTeamId: view.teams[0],
        homeScore: view.score[1],
        awayScore: view.score[0],
        innings: countInnings(view),
        schemaVersion: NEW_ENGINE_HISTORY_VERSION,
      });
      // Loads the new engine, which the pages around a game have no other use for.
      const { EngineGameStore } = await import("@feat/engineGames/storage/engineGameStore");
      await EngineGameStore.settle(id);
    } catch (err) {
      appLog.warn(`[finishNewEngineGame] could not count ${id}, which is tried again:`, err);
    }
  }
};
