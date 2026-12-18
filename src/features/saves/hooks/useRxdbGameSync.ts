import * as React from "react";

import type { GameAction, State } from "@feat/gameplay/context/index";
import { useGameContext, useSimulationCommandReader } from "@feat/gameplay/context/index";
import { SaveStore } from "@feat/saves/storage/saveStore";
import { appLog } from "@shared/utils/logger";
import { getRngState } from "@shared/utils/rng";

import type { StateSnapshot } from "@storage/types";

import { createProgressWriter } from "./progressCheckpoint";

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
  captureInput?: (state: State) => StateSnapshot["managerInput"];
};

/**
 * Wires the RxDB event store into the live game loop:
 * - flushes game actions to SaveStore.appendEvents() whenever pitchKey advances
 * - checkpoints progress on interruptions, decisions, half-innings and game end
 *
 * All RxDB writes are fire-and-forget (errors are swallowed) so failures never
 * block the UI.
 */
export const useRxdbGameSync = (
  rxSaveIdRef: React.MutableRefObject<string | null>,
  actionBufferRef: React.MutableRefObject<GameAction[]>,
  { wasAlreadyFinalOnLoad = false, managerControls, captureInput }: UseRxdbGameSyncOptions = {},
): void => {
  const { dispatch: _d, dispatchLog: _dl, log: _l, ...gameState } = useGameContext();
  const { pitchKey, inning, atBat, gameOver, pendingDecision } = gameState;
  const commands = useSimulationCommandReader();
  const [save] = React.useState(createProgressWriter);

  // A command can advance the PRNG before React publishes its new state.
  // Capture both together and use the latest committed manager settings.
  const checkpoint = React.useEffectEvent(() => {
    const saveId = rxSaveIdRef.current;
    if (!saveId || wasAlreadyFinalOnLoad) return;
    const state = commands?.readLatest() ?? gameState;
    // A slot replacement may still be publishing its new manager settings.
    if (state.gameInstanceId !== gameState.gameInstanceId) return;
    const managerInput = captureInput?.(state);
    save(saveId, {
      state,
      rngState: getRngState(),
      ...(managerControls && { managerControls }),
      ...(managerInput && { managerInput }),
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

  // Background PiP can advance beyond the initial visibility change. A
  // manager prompt or answer can also change without advancing pitchKey.
  const halfKey = inning * 2 + atBat;
  const previous = React.useRef({ halfKey, pitchKey, pendingDecision });

  React.useEffect(() => {
    const prior = previous.current;
    if (
      gameOver ||
      halfKey !== prior.halfKey ||
      pendingDecision !== prior.pendingDecision ||
      (document.hidden && pitchKey !== prior.pitchKey)
    )
      checkpoint();
    previous.current = { halfKey, pitchKey, pendingDecision };
  }, [gameOver, halfKey, pendingDecision, pitchKey]);

  React.useEffect(() => {
    // Follow the source tab even when an external output remains visible.
    // Mobile browsers can discard it without unmounting React or firing unload.
    const hide = () => {
      if (document.hidden) checkpoint();
    };
    const flush = () => checkpoint();
    document.addEventListener("visibilitychange", hide);
    document.addEventListener("freeze", flush);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      document.removeEventListener("freeze", flush);
      window.removeEventListener("pagehide", flush);
      checkpoint();
    };
  }, []);
};
