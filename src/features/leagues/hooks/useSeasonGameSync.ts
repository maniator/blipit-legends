import * as React from "react";

import { useGameContext } from "@feat/gameplay/context/index";
import { useIsNewEngineGame } from "@feat/gameplay/context/newEngine";
import { summarizeGame } from "@feat/gameplay/sim/headless";
import { withSeasonLock } from "@feat/league/utils/seasonLock";
import { clearSeasonGameProgress } from "@feat/leagues/storage/seasonGameProgress";
import { applySeasonGameResult } from "@feat/leagues/utils/applySeasonGameResult";
import { appLog } from "@shared/utils/logger";

import { getDb } from "@storage/db";

/**
 * Mirrors the `useGameHistorySync` pattern for the league-season path.
 *
 * When `seasonGameIdRef.current` is set and the game reaches FINAL, commits the
 * result to the `seasonGames` record, from which standings, pitcher rest and the
 * current game day follow.
 *
 * Idempotency is enforced by:
 *   1. Session-level `committedRef` — set on first successful commit.
 *   2. `applySeasonGameResult` checking `seasonGames.status === 'completed'`
 *      before writing — safe against duplicate calls.
 *
 * Resets the committed flag when `seasonGameIdRef.current` changes (new game).
 */
export const useSeasonGameSync = (
  seasonGameIdRef: React.MutableRefObject<string | undefined>,
): void => {
  const gameState = useGameContext();
  const { gameOver } = gameState;
  // Those games are counted in one go with their stats (useGameHistorySync).
  const isNewEngineGame = useIsNewEngineGame();
  const gameStateRef = React.useRef(gameState);
  gameStateRef.current = gameState;

  const committedRef = React.useRef(false);
  const prevSeasonGameIdRef = React.useRef<string | undefined>(undefined);

  // Reset committed flag whenever the season game ID changes (new game session).
  // This effect intentionally has no dependency array so it runs on every render
  // to detect changes to seasonGameIdRef.current (refs don't trigger re-renders).
  // This mirrors the identical pattern in useGameHistorySync.
  React.useEffect(() => {
    const current = seasonGameIdRef.current;
    if (current !== prevSeasonGameIdRef.current) {
      prevSeasonGameIdRef.current = current;
      committedRef.current = false;
    }
  });

  React.useEffect(() => {
    if (!gameOver || isNewEngineGame) return;
    const seasonGameId = seasonGameIdRef.current;
    if (!seasonGameId) return;
    if (committedRef.current) return;

    committedRef.current = true;

    const summary = summarizeGame(gameStateRef.current);

    getDb()
      .then((db) => withSeasonLock(() => applySeasonGameResult(db, seasonGameId, summary)))
      .then(() => clearSeasonGameProgress(seasonGameId))
      .catch((err) => {
        appLog.error("[useSeasonGameSync] failed to apply season game result", err);
        // Non-fatal: career stats are already committed by useGameHistorySync.
        // Reset so the user can retry by re-navigating (edge case only).
        committedRef.current = false;
      });
  }, [gameOver, seasonGameIdRef, isNewEngineGame]);
};
