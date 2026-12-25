import * as React from "react";

import {
  GameHistoryStore,
  NEW_ENGINE_HISTORY_VERSION,
} from "@feat/careerStats/storage/gameHistoryStore";
import { buildGameStatRows } from "@feat/careerStats/utils/buildGameStatRows";
import { useGameContext } from "@feat/gameplay/context/index";
import { type GameKeeper, useIsNewEngineGame } from "@feat/gameplay/context/newEngine";
import { countInnings } from "@feat/gameplay/sim/summarizeGame";
import { commitSeasonGameStats } from "@feat/leagues/utils/commitSeasonGameStats";
import { countLeagueGame } from "@feat/leagues/utils/finishNewEngineGame";
import { appLog } from "@shared/utils/logger";
import { getRngState, getSeed } from "@shared/utils/rng";

/** Maximum number of automatic retry attempts after a transient commit failure. */
const MAX_COMMIT_RETRIES = 3;

type ResultKeeper = Pick<GameKeeper, "id" | "flush" | "isGone" | "settle">;

/**
 * A result of the new engine is on the disk before it is counted, and marked as counted after. If
 * the app closes in between, it is counted when the game is opened again.
 */
const countAndSettle = async (keeper: ResultKeeper, count: () => Promise<void>): Promise<void> => {
  const isStored = await keeper.flush();
  if (!isStored && !keeper.isGone()) throw new Error("The result could not be stored");
  await count();
  await keeper.settle();
};

/**
 * Hooks into the game's gameOver state and commits a completed game to RxDB
 * exactly once per game session.
 *
 * Idempotency is enforced at two levels:
 *   1. Session-level: `inFlightRef` prevents concurrent commit attempts for a game, and
 *      `committedRef` is set to its id only after a successful commit. On transient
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
  /** What keeps the game on screen, if the new engine plays it. */
  currentKeeper?: () => ResultKeeper | null,
  /** Whether the game can be stored at the moment. When it can again, its result is counted. */
  canBeStored = true,
): { isCommitting: boolean } => {
  const gameContext = useGameContext();
  const { gameOver, gameInstanceId } = gameContext;
  const isNewEngineGame = useIsNewEngineGame();

  // The game that is over and has been committed, until another one is played.
  const committedRef = React.useRef<string | null>(null);
  // Prevents a second commit attempt for a game while one is already in-flight. Another game may
  // be opened, and be over too, before the first one is done.
  const inFlightRef = React.useRef(new Set<string>());
  // Capture the wasAlreadyFinalOnLoad flag in a ref so the effect sees the latest value.
  const alreadyFinalRef = React.useRef(wasAlreadyFinalOnLoad);
  alreadyFinalRef.current = wasAlreadyFinalOnLoad;
  // Incremented on transient failure so the effect re-fires automatically (capped at 3).
  const [retryCount, setRetryCount] = React.useState(0);
  // True while a commit is in-flight (used to show "Saving…" UI).
  const [isCommitting, setIsCommitting] = React.useState(false);

  const currentKeeperRef = React.useRef(currentKeeper);
  currentKeeperRef.current = currentKeeper;

  const gameStateRef = React.useRef(gameContext);
  gameStateRef.current = gameContext;

  React.useEffect(() => {
    if (!gameOver) {
      committedRef.current = null;
      return;
    }
    if (alreadyFinalRef.current) return;

    const saveId = rxSaveIdRef.current;
    const state = gameStateRef.current;

    // gameInstanceId is always present (set in createFreshGameState via generateGameInstanceId).
    // Fall back to saveId as a safeguard. If both are absent bail out.
    const gameId = seasonGameIdRef?.current ?? state.countsAs ?? state.gameInstanceId ?? saveId;
    if (!gameId) return;
    // Two games on the new engine can count as one, and each of them has to be settled.
    const ownId = state.gameInstanceId ?? gameId;
    const inFlight = inFlightRef.current;
    if (committedRef.current === ownId || inFlight.has(ownId)) return;

    inFlight.add(ownId);
    setIsCommitting(true);

    const gameMeta = {
      playedAt: Date.now(),
      seed: getSeed()?.toString(36) ?? "",
      // The new engine has dice of its own. Counting a game again must find the same run.
      rngState: isNewEngineGame ? null : getRngState(),
      homeTeamId: state.teams[1],
      awayTeamId: state.teams[0],
      homeScore: state.score[1],
      awayScore: state.score[0],
      innings: countInnings(state),
      ...(isNewEngineGame && { schemaVersion: NEW_ENGINE_HISTORY_VERSION }),
      // Two games can count as one, when they go on from two saves of it.
      ...(isNewEngineGame && !seasonGameIdRef?.current
        ? { committedBySaveId: state.gameInstanceId }
        : saveId && { committedBySaveId: saveId }),
    };

    const isLeagueGame = Boolean(seasonGameIdRef?.current);
    const count = () => {
      // On the old engine, useSeasonGameSync stores the result of a league game.
      if (isLeagueGame && isNewEngineGame) return countLeagueGame(gameId, state, gameMeta);
      const { statRows, pitcherRows } = buildGameStatRows(state, gameId);
      const commit = isLeagueGame ? commitSeasonGameStats : GameHistoryStore.commitCompletedGame;
      return commit(gameId, gameMeta, statRows, pitcherRows);
    };
    const keeper = isNewEngineGame ? currentKeeperRef.current?.() : null;
    const isKept = keeper && keeper.id === (state.countsAs ? state.gameInstanceId : gameId);
    const counted = isKept ? countAndSettle(keeper, count) : count();
    counted
      .then(() => {
        const { gameOver: isOver, gameInstanceId: idNow } = gameStateRef.current;
        if (isOver && idNow === state.gameInstanceId) committedRef.current = ownId;
        inFlight.delete(ownId);
        setIsCommitting(inFlight.size > 0);
      })
      .catch((err) => {
        appLog.error("useGameHistorySync: failed to commit completed game", err);
        inFlight.delete(ownId);
        setIsCommitting(inFlight.size > 0);
        // Increment retry nonce so this effect re-fires automatically.
        // Capped at 3 to prevent an infinite loop on persistent DB errors.
        setRetryCount((c) => (c < MAX_COMMIT_RETRIES ? c + 1 : c));
      });
  }, [
    gameOver,
    gameInstanceId,
    rxSaveIdRef,
    seasonGameIdRef,
    retryCount,
    isNewEngineGame,
    canBeStored,
  ]);

  return React.useMemo(() => ({ isCommitting }), [isCommitting]);
};
