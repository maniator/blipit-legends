import * as React from "react";

import { GameHistoryStore } from "@feat/careerStats/storage/gameHistoryStore";
import { buildGameStatRows } from "@feat/careerStats/utils/buildGameStatRows";
import { useGameContext } from "@feat/gameplay/context/index";
import { type GameKeeper, useIsNewEngineGame } from "@feat/gameplay/context/newEngine";
import { countInnings } from "@feat/gameplay/sim/summarizeGame";
import { commitSeasonGameStats } from "@feat/leagues/utils/commitSeasonGameStats";
import { appLog } from "@shared/utils/logger";
import { getRngState, getSeed } from "@shared/utils/rng";

/** Maximum number of automatic retry attempts after a transient commit failure. */
const MAX_COMMIT_RETRIES = 3;

/**
 * Hooks into the game's gameOver state and commits a completed game to RxDB
 * exactly once per game session.
 *
 * Idempotency is enforced at two levels:
 *   1. Session-level: an `inFlightRef` prevents concurrent commit attempts, and
 *      `committedRef` is set to true only after a successful commit. On transient
 *      failure the `retryCount` state is incremented (up to 3) so the effect
 *      re-fires without requiring a page reload.
 *   2. DB-level: `GameHistoryStore.commitCompletedGame` uses `gameInstanceId`
 *      as the CompletedGameRecord primary key — any concurrent insert of the same
 *      key is treated as "already committed", and missing stat rows are still written
 *      so a partial prior write never permanently loses stats.
 *
 * Loading an already-FINAL save must NOT trigger a new commit. The hook guards
 * against this by checking `wasAlreadyFinalOnLoad` — set when the save is
 * restored with `gameOver === true` from `stateSnapshot`.
 */
export const useGameHistorySync = (
  rxSaveIdRef: React.MutableRefObject<string | null>,
  /** Pass true when the save being loaded was already in FINAL state. */
  wasAlreadyFinalOnLoad: boolean,
  /** Set while a league season game is played. */
  seasonGameIdRef?: React.MutableRefObject<string | undefined>,
  /** Stores a result of the new engine before it is counted, and marks it as counted after. */
  newGame?: { storeResult: () => Promise<void>; settle: GameKeeper["settle"] },
): { isCommitting: boolean } => {
  const gameContext = useGameContext();
  const { gameOver } = gameContext;
  const isNewEngineGame = useIsNewEngineGame();

  // True after we have successfully committed this game session.
  const committedRef = React.useRef(false);
  // Prevents a second commit attempt while one is already in-flight.
  const inFlightRef = React.useRef(false);
  // Capture the wasAlreadyFinalOnLoad flag in a ref so the effect sees the latest value.
  const alreadyFinalRef = React.useRef(wasAlreadyFinalOnLoad);
  alreadyFinalRef.current = wasAlreadyFinalOnLoad;
  // Incremented on transient failure so the effect re-fires automatically (capped at 3).
  const [retryCount, setRetryCount] = React.useState(0);
  // True while a commit is in-flight (used to show "Saving…" UI).
  const [isCommitting, setIsCommitting] = React.useState(false);

  const newGameRef = React.useRef(newGame);
  newGameRef.current = newGame;

  const gameStateRef = React.useRef(gameContext);
  gameStateRef.current = gameContext;

  React.useEffect(() => {
    if (!gameOver) return;
    // Skip if: already committed, in-flight, or the game was already FINAL when loaded.
    if (committedRef.current || inFlightRef.current || alreadyFinalRef.current) return;

    const saveId = rxSaveIdRef.current;
    const state = gameStateRef.current;

    // gameInstanceId is always present (set in createFreshGameState via generateGameInstanceId).
    // Fall back to saveId as a safeguard. If both are absent bail out.
    const gameId = seasonGameIdRef?.current ?? state.gameInstanceId ?? saveId;
    if (!gameId) return;

    inFlightRef.current = true;
    setIsCommitting(true);

    const { statRows, pitcherRows } = buildGameStatRows(state, gameId);

    const gameMeta = {
      playedAt: Date.now(),
      seed: getSeed()?.toString(36) ?? "",
      rngState: getRngState(),
      homeTeamId: state.teams[1],
      awayTeamId: state.teams[0],
      homeScore: state.score[1],
      awayScore: state.score[0],
      innings: countInnings(state),
      ...(saveId ? { committedBySaveId: saveId } : {}),
    };

    const commit = seasonGameIdRef?.current
      ? commitSeasonGameStats
      : GameHistoryStore.commitCompletedGame;
    const count = () => commit(gameId, gameMeta, statRows, pitcherRows);
    // If the app closes in between, the stored result is counted when the game is opened again.
    const keeper = isNewEngineGame ? newGameRef.current : undefined;
    const counted = keeper
      ? keeper
          .storeResult()
          .then(count)
          .then(() => keeper.settle())
      : count();
    counted
      .then(() => {
        committedRef.current = true;
        inFlightRef.current = false;
        setIsCommitting(false);
      })
      .catch((err) => {
        appLog.error("useGameHistorySync: failed to commit completed game", err);
        inFlightRef.current = false;
        setIsCommitting(false);
        // Increment retry nonce so this effect re-fires automatically.
        // Capped at 3 to prevent an infinite loop on persistent DB errors.
        setRetryCount((c) => (c < MAX_COMMIT_RETRIES ? c + 1 : c));
      });
  }, [gameOver, rxSaveIdRef, seasonGameIdRef, retryCount, isNewEngineGame]);

  // Reset the committed flag when a new save is loaded (rxSaveIdRef changes).
  // This ensures a new game session can be committed even within the same
  // browser tab.  Guard against the SPEED_INSTANT race: if a commit started via
  // gameInstanceId is still in-flight when saveId transitions null → "save_*",
  // don't clear inFlightRef or isCommitting — the commit must finish first.
  const prevSaveIdRef = React.useRef<string | null>(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- intentionally runs on every render to detect rxSaveIdRef.current changes (refs don't trigger re-renders)
  React.useEffect(() => {
    const current = rxSaveIdRef.current;
    if (current !== prevSaveIdRef.current) {
      prevSaveIdRef.current = current;
      committedRef.current = false;
      if (!inFlightRef.current) {
        setIsCommitting(false);
      }
    }
  });

  return React.useMemo(() => ({ isCommitting }), [isCommitting]);
};
