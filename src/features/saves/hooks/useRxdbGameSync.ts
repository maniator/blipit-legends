import * as React from "react";

import type { GameAction } from "@feat/gameplay/context/index";
import { useGameContext } from "@feat/gameplay/context/index";
import { useIsNewEngineGame } from "@feat/gameplay/context/newEngine";
import { SaveStore } from "@feat/saves/storage/saveStore";
import { forgetStartedGame } from "@feat/saves/storage/startedGame";
import { appLog } from "@shared/utils/logger";
import { getRngState } from "@shared/utils/rng";

import type { ProgressSummary } from "@storage/types";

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
export type GameProgress = { pitchKey: number; summary: ProgressSummary };

type UseRxdbGameSyncOptions = {
  /** When true, skips the game-over updateProgress write (save is already FINAL). */
  wasAlreadyFinalOnLoad?: boolean;
};

/**
 * Wires the RxDB event store into the live game loop:
 * - flushes game actions to SaveStore.appendEvents() whenever pitchKey advances
 * - calls SaveStore.updateProgress() (with full stateSnapshot) on half-inning
 *   transitions and game end so saves can be restored deterministically
 *
 * All RxDB writes are fire-and-forget (errors are swallowed) so failures never
 * block the UI.
 */
export const useRxdbGameSync = (
  rxSaveIdRef: React.MutableRefObject<string | null>,
  actionBufferRef: React.MutableRefObject<GameAction[]>,
  { wasAlreadyFinalOnLoad = false }: UseRxdbGameSyncOptions = {},
): { captureProgress: () => GameProgress } => {
  const { dispatch: _d, dispatchLog: _dl, log: _l, ...gameState } = useGameContext();
  const { pitchKey, inning, atBat, gameOver } = gameState;
  const isNewEngineGame = useIsNewEngineGame();

  // Always-current ref of game state — read by effects without re-creating them.
  const gameStateRef = React.useRef(gameState);
  gameStateRef.current = gameState;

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
      },
    };
  }, []);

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
      // These games aren't saved yet, and their moves must not end up in another game's save.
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

    const state = gameStateRef.current;
    SaveStore.updateProgress(saveId, state.pitchKey, {
      scoreSnapshot: { away: state.score[0], home: state.score[1] },
      inningSnapshot: { inning: state.inning, atBat: state.atBat },
      stateSnapshot: {
        state: state,
        rngState: getRngState(),
      },
    }).catch((err) => {
      appLog.error("useRxdbGameSync: failed to update progress (half-inning)", err);
    });
  }, [halfKey, rxSaveIdRef]);

  // Update progress when the game ends.
  React.useEffect(() => {
    if (!gameOver) return;
    // Its stats count now, so it must not start again, even if it could never be saved.
    forgetStartedGame();
    // Skip if the save was already in FINAL state when loaded — re-marking it
    // is redundant and triggers a console error from updateProgress.
    if (wasAlreadyFinalOnLoadRef.current) return;
    const saveId = rxSaveIdRef.current;
    if (!saveId) return;
    const state = gameStateRef.current;
    SaveStore.updateProgress(saveId, state.pitchKey, {
      scoreSnapshot: { away: state.score[0], home: state.score[1] },
      stateSnapshot: {
        state: state,
        rngState: getRngState(),
      },
    }).catch((err) => {
      appLog.error(`useRxdbGameSync: failed to update progress (game over) saveId=${saveId}`, err);
    });
  }, [gameOver, rxSaveIdRef]);

  // Save current state when the component unmounts (SPA navigation away from /game).
  // This fires when React Router unmounts the GamePage route element.  It is NOT
  // a replacement for useBeforeUnload (which fires on tab-close/browser-refresh);
  // those are handled by the half-inning save above.  Refs are used here so the
  // cleanup always captures the latest values without re-creating the effect.
  React.useEffect(() => {
    return () => {
      const saveId = rxSaveIdRef.current; // eslint-disable-line react-hooks/exhaustive-deps -- intentional: reading latest ref value at unmount
      if (!saveId || !gameStateRef.current) return;
      const state = gameStateRef.current;
      SaveStore.updateProgress(saveId, state.pitchKey, {
        scoreSnapshot: { away: state.score[0], home: state.score[1] },
        inningSnapshot: { inning: state.inning, atBat: state.atBat },
        stateSnapshot: {
          state: state,
          rngState: getRngState(),
        },
      }).catch((err) => {
        appLog.error("useRxdbGameSync: failed to save state on unmount", err);
      });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional: cleanup-only effect; refs always have latest values
  }, []);

  return { captureProgress };
};
