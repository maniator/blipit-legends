import * as React from "react";

import type { GameAction } from "@feat/gameplay/context/index";
import { useGameContext } from "@feat/gameplay/context/index";
import { useIsNewEngineGame } from "@feat/gameplay/context/newEngine";
import { keepLeftGame } from "@feat/saves/storage/leftGame";
import { SaveStore } from "@feat/saves/storage/saveStore";
import { forgetStartedGame } from "@feat/saves/storage/startedGame";
import { keepTrying } from "@feat/saves/utils/keepTrying";
import { keepGameWhenAsked } from "@shared/utils/keepGame";
import { appLog } from "@shared/utils/logger";
import { getRngState } from "@shared/utils/rng";
import { currentSeedStr } from "@shared/utils/saves";

import type { GameSaveSetup, ProgressSummary } from "@storage/types";

/** Action types that represent meaningful game events (stored in the event log). */
const GAME_EVENT_TYPES = new Set([
  "hit",
  "strike",
  "foul",
  "wait",
  "steal_attempt",
  "bunt_attempt",
  "intentional_walk",
  "set_one_pitch_modifier",
  "set_pinch_hitter_strategy",
  "set_defensive_shift",
  "skip_decision",
  "set_pending_decision",
]);

/** Where a game stands, as `SaveStore.updateProgress` stores it. */
export type GameProgress = {
  pitchKey: number;
  summary: ProgressSummary & Required<Pick<ProgressSummary, "stateSnapshot" | "setup">>;
};

type UseRxdbGameSyncOptions = {
  /** False until the game that belongs to the save is the one in the context. */
  gameShown: boolean;
  /** How the game is managed right now, which may differ from how it was started. */
  setup: Omit<GameSaveSetup, "homeTeam" | "awayTeam">;
  /** When true, skips the game-over updateProgress write (save is already FINAL). */
  wasAlreadyFinalOnLoad?: boolean;
};

/**
 * Wires the RxDB event store into the live game loop:
 * - flushes game actions to SaveStore.appendEvents() whenever pitchKey advances
 * - calls SaveStore.updateProgress() (with full stateSnapshot) on half-inning
 *   transitions, on game end and whenever the page may be going away
 * - keeps the exact position in session storage in that last case, because a page
 *   that reloads may not live long enough for the database write
 *
 * All RxDB writes are fire-and-forget (errors are swallowed) so failures never
 * block the UI.
 */
export const useRxdbGameSync = (
  rxSaveIdRef: React.MutableRefObject<string | null>,
  actionBufferRef: React.MutableRefObject<GameAction[]>,
  { gameShown, setup, wasAlreadyFinalOnLoad = false }: UseRxdbGameSyncOptions,
): { captureProgress: () => GameProgress } => {
  const { dispatch: _d, dispatchLog: _dl, log: _l, ...gameState } = useGameContext();
  const { pitchKey, inning, atBat, gameOver } = gameState;
  const isNewEngineGame = useIsNewEngineGame();

  // Always-current ref of game state — read by effects without re-creating them.
  const gameStateRef = React.useRef(gameState);
  gameStateRef.current = gameState;
  const isNewEngineGameRef = React.useRef(isNewEngineGame);
  isNewEngineGameRef.current = isNewEngineGame;
  const setupRef = React.useRef(setup);
  setupRef.current = setup;
  const gameShownRef = React.useRef(gameShown);
  gameShownRef.current = gameShown && !isNewEngineGame;

  // Always-current ref for wasAlreadyFinalOnLoad so the gameOver effect can read
  // the latest value without being in its dependency array.  The value can change
  // during the hook's lifetime when the user loads a different save mid-session
  // (e.g. FINAL → in-progress), so we keep the ref up-to-date on every render.
  const wasAlreadyFinalOnLoadRef = React.useRef(wasAlreadyFinalOnLoad);
  wasAlreadyFinalOnLoadRef.current = wasAlreadyFinalOnLoad;

  // The random position that belongs to the last rendered state. Another game may already be
  // using the generator when a slow save arrives after this one was left.
  const rngStateRef = React.useRef(getRngState());
  React.useEffect(() => {
    rngStateRef.current = getRngState();
  });

  const captureProgress = React.useCallback((): GameProgress => {
    const state = gameStateRef.current;
    return {
      pitchKey: state.pitchKey,
      summary: {
        scoreSnapshot: { away: state.score[0], home: state.score[1] },
        inningSnapshot: { inning: state.inning, atBat: state.atBat },
        stateSnapshot: { state, rngState: rngStateRef.current },
        setup: { ...setupRef.current, awayTeam: state.teams[0], homeTeam: state.teams[1] },
      },
    };
  }, []);

  const saveProgress = React.useCallback(
    (saveId: string, when: string) => {
      // The new engine's games are stored by `useNewGameKeeper`.
      if (isNewEngineGameRef.current) return;
      const { pitchKey: position, summary } = captureProgress();
      // An old tab with this game must not undo what was played in another one.
      const options = { unlessAhead: true };
      SaveStore.updateProgress(saveId, position, summary, options).catch((err) => {
        appLog.error(`useRxdbGameSync: failed to update progress (${when}) saveId=${saveId}`, err);
      });
    },
    [captureProgress],
  );
  // What was done in a new engine's game must not end up in the save that is loaded after it.
  const wasNewEngineGameRef = React.useRef(isNewEngineGame);
  React.useEffect(() => {
    if (wasNewEngineGameRef.current && !isNewEngineGame) actionBufferRef.current.length = 0;
    wasNewEngineGameRef.current = isNewEngineGame;
  }, [isNewEngineGame, actionBufferRef]);

  const prevPitchKeyRef = React.useRef<number | null>(null);

  // Flush buffered actions to RxDB when pitchKey advances.
  React.useEffect(() => {
    if (prevPitchKeyRef.current === null) {
      prevPitchKeyRef.current = pitchKey;
      return;
    }
    if (pitchKey === prevPitchKeyRef.current) return;
    // Capture the pitchKey *before* the advance — events are tagged with the
    // position at which they were applied (the game moment they occurred in).
    const eventAt = prevPitchKeyRef.current;
    prevPitchKeyRef.current = pitchKey;

    if (isNewEngineGame) {
      // These games keep their own events, and their moves must not end up in another game's save.
      actionBufferRef.current.length = 0;
      return;
    }

    const saveId = rxSaveIdRef.current;

    // Keep the buffer intact until the save ID is available (createSave may
    // still be resolving).  Actions will be flushed on the next pitchKey advance.
    if (!saveId) return;

    const pending = actionBufferRef.current.splice(0);

    const events = pending
      .filter((a) => GAME_EVENT_TYPES.has(a.type))
      .map((a) => ({
        type: a.type,
        at: eventAt,
        // Ensure payload is always an object — some action types (e.g.
        // set_one_pitch_modifier, set_pinch_hitter_strategy, set_defensive_shift)
        // dispatch string/boolean values directly; undefined/null become {}.
        payload:
          a.payload === undefined || a.payload === null
            ? {}
            : typeof a.payload === "object"
              ? (a.payload as Record<string, unknown>)
              : { value: a.payload },
      }));

    if (events.length > 0) {
      SaveStore.appendEvents(saveId, events).catch((err) => {
        appLog.error("useRxdbGameSync: failed to append events", err);
      });
    }
  }, [pitchKey, rxSaveIdRef, actionBufferRef, isNewEngineGame]);

  // Update progress on half-inning transitions — store a full stateSnapshot
  // so the save can be resumed without replaying all events.
  const halfKey = inning * 2 + atBat;
  const prevHalfKeyRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    if (prevHalfKeyRef.current === null) {
      prevHalfKeyRef.current = halfKey;
      return;
    }
    if (halfKey === prevHalfKeyRef.current) return;
    prevHalfKeyRef.current = halfKey;

    // Skip if the game just ended in this same render — the game-over effect
    // will write the final state.  Both effects fire when halfKey and gameOver
    // change together (last half-inning + FINAL in one state transition).
    // Writing from both causes an RxDB CONFLICT on the same document revision.
    if (gameStateRef.current.gameOver) return;

    const saveId = rxSaveIdRef.current;
    if (!saveId) return;

    saveProgress(saveId, "half-inning");
  }, [halfKey, rxSaveIdRef, saveProgress]);

  const isMountedRef = React.useRef(false);
  React.useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Update progress when the game ends.
  React.useEffect(() => {
    if (!gameOver) return;
    // Its stats count now, so it must not start again, even if it could never be saved.
    forgetStartedGame();
    // Skip if the save was already in FINAL state when loaded — re-marking it
    // is redundant and triggers a console error from updateProgress.
    if (wasAlreadyFinalOnLoadRef.current) return;
    const saveId = rxSaveIdRef.current;
    if (!saveId || isNewEngineGameRef.current) return;
    // No later write would make up for this one.
    const { pitchKey: position, summary } = captureProgress();
    keepTrying(
      `result ${saveId}`,
      () => SaveStore.updateProgress(saveId, position, summary, { unlessAhead: true }),
      () => isMountedRef.current && rxSaveIdRef.current === saveId,
    ).catch((err: unknown) => {
      appLog.error(`useRxdbGameSync: failed to save the result saveId=${saveId}`, err);
    });
  }, [gameOver, rxSaveIdRef, captureProgress]);

  // Save the exact position whenever the page may be going away: a reload, a closed or hidden tab,
  // or another screen of the app.
  React.useEffect(() => {
    const keepPosition = () => {
      const saveId = rxSaveIdRef.current;
      // A finished game was saved at the final out. If that write is cut off, the last position
      // before it is played out again, so that the result still counts.
      if (!gameShownRef.current || gameStateRef.current.gameOver) return;
      // A league game is kept by useSeasonGameProgress. Any other without a save can't be kept.
      if (!saveId) return setupRef.current.seasonGameId ? undefined : false;
      const { pitchKey: progressIdx, summary } = captureProgress();
      const { stateSnapshot, setup: latestSetup } = summary;
      const position = { id: saveId, seed: currentSeedStr(), progressIdx, setup: latestSetup };
      // The position says more than the start of the game does.
      const isKept = keepLeftGame({ ...position, stateSnapshot });
      if (isKept) forgetStartedGame(saveId);
      saveProgress(saveId, "leaving");
      return isKept;
    };
    const keepIfHidden = () => {
      if (document.visibilityState === "hidden") keepPosition();
    };
    window.addEventListener("pagehide", keepPosition);
    const stopKeeping = keepGameWhenAsked(keepPosition);
    document.addEventListener("visibilitychange", keepIfHidden);
    return () => {
      window.removeEventListener("pagehide", keepPosition);
      stopKeeping();
      document.removeEventListener("visibilitychange", keepIfHidden);
      keepPosition();
    };
  }, [rxSaveIdRef, captureProgress, saveProgress]);

  return { captureProgress };
};
