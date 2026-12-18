import * as React from "react";

import type { GameAction } from "@feat/gameplay/context/index";
import { useGameContext, useSimulationCommandReader } from "@feat/gameplay/context/index";
import { SaveStore } from "@feat/saves/storage/saveStore";
import { appLog } from "@shared/utils/logger";
import { getRngState } from "@shared/utils/rng";

import type { StateSnapshot } from "@storage/types";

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

type UseRxdbGameSyncOptions = {
  /** When true, skips the game-over updateProgress write (save is already FINAL). */
  wasAlreadyFinalOnLoad?: boolean;
  managerControls?: StateSnapshot["managerControls"];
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
  { wasAlreadyFinalOnLoad = false, managerControls }: UseRxdbGameSyncOptions = {},
): void => {
  const { dispatch: _d, dispatchLog: _dl, log: _l, ...gameState } = useGameContext();
  const { pitchKey, inning, atBat, gameOver } = gameState;
  const commands = useSimulationCommandReader();

  // A command can advance the PRNG before React publishes its new state.
  // Capture both together and use the latest committed manager settings.
  const checkpoint = React.useEffectEvent(() => {
    const saveId = rxSaveIdRef.current;
    if (!saveId || wasAlreadyFinalOnLoad) return;
    const state = commands?.readLatest() ?? gameState;
    SaveStore.updateProgress(saveId, state.pitchKey, {
      scoreSnapshot: { away: state.score[0], home: state.score[1] },
      inningSnapshot: { inning: state.inning, atBat: state.atBat },
      stateSnapshot: {
        state,
        rngState: getRngState(),
        ...(managerControls && { managerControls }),
      },
    }).catch((err) => {
      appLog.error("useRxdbGameSync: failed to update progress", err);
    });
  });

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

    const saveId = rxSaveIdRef.current;

    // Keep the buffer intact until the save ID is available (createSave may
    // still be resolving).  Actions will be flushed on the next pitchKey advance.
    if (!saveId) return;

    const pending = actionBufferRef.current.splice(0);

    // A restore can switch save slots before the next pitch. Manager actions
    // awaiting that pitch belong to the previous session, even at equal counts.
    const first = pending.reduce(
      (start, action, index) =>
        action.type === "restore_game" || action.type === "reset" ? index + 1 : start,
      0,
    );
    const events = pending
      .filter((a, index) => index >= first && GAME_EVENT_TYPES.has(a.type))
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
  }, [pitchKey, rxSaveIdRef, actionBufferRef]);

  // One write even when the game and half-inning end together.
  const halfKey = inning * 2 + atBat;
  const prevHalfKeyRef = React.useRef(halfKey);

  React.useEffect(() => {
    if (gameOver || halfKey !== prevHalfKeyRef.current) checkpoint();
    prevHalfKeyRef.current = halfKey;
  }, [gameOver, halfKey]);

  React.useEffect(() => () => checkpoint(), []);
};
