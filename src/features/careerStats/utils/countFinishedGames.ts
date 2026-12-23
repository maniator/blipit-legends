import {
  GameHistoryStore,
  NEW_ENGINE_HISTORY_VERSION,
} from "@feat/careerStats/storage/gameHistoryStore";
import { buildGameStatRows } from "@feat/careerStats/utils/buildGameStatRows";
import type { EngineGameRecord } from "@feat/engineGames/storage/types";
import type { State } from "@feat/gameplay/context/index";
import { countInnings } from "@feat/gameplay/sim/summarizeGame";
import { appLog } from "@shared/utils/logger";

import type { BallgameDb } from "@storage/db";
import { findStoredDocs } from "@storage/storedDocs";

/** What career stats keep about a stored game that is over. */
export const storedResult = (view: State, { updated, body }: EngineGameRecord) => ({
  playedAt: updated,
  seed: body.app.seed ?? "",
  rngState: null,
  homeTeamId: view.teams[1],
  awayTeamId: view.teams[0],
  homeScore: view.score[1],
  awayScore: view.score[0],
  innings: countInnings(view),
  schemaVersion: NEW_ENGINE_HISTORY_VERSION,
});

/**
 * Counts the games outside a league that were over when the app closed, but not in the career
 * stats yet. A game that ends while the app is open is counted by its own page. Doing it twice
 * changes nothing.
 */
export const countFinishedGames = async (db: BallgameDb): Promise<void> => {
  const over = await findStoredDocs<EngineGameRecord>(db.engineGames, {
    status: "final",
    seasonGameId: "",
  });
  for (const game of over) {
    const { view } = game.body.app;
    if (!view?.gameOver || game.updated >= performance.timeOrigin) continue;
    try {
      const countsAs = view.countsAs ?? game.id;
      const { statRows, pitcherRows } = buildGameStatRows(view, countsAs);
      const result = { ...storedResult(view, game), committedBySaveId: game.id };
      await GameHistoryStore.commitCompletedGame(countsAs, result, statRows, pitcherRows);
      // Loads the new engine, which the pages around a game have no other use for.
      const { EngineGameStore } = await import("@feat/engineGames/storage/engineGameStore");
      await EngineGameStore.settle(game.id);
    } catch (err) {
      appLog.warn(`[countFinishedGames] could not count ${game.id}, which is tried again:`, err);
    }
  }
};
