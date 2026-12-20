import * as React from "react";

import type { GameAction, State } from "@feat/gameplay/context/index";
import { useGameContext, useSimulationCommandReader } from "@feat/gameplay/context/index";
import { SaveStore } from "@feat/saves/storage/saveStore";
import { appLog } from "@shared/utils/logger";
import { getRngState } from "@shared/utils/rng";

import type { StateSnapshot } from "@storage/types";

import { createProgressWriter } from "./progressCheckpoint";
import { rememberSlot } from "./resumeSlot";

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
  "make_substitution",
  "set_defensive_shift",
  "skip_decision",
  "set_pending_decision",
]);

/** Stamp at dispatch, before either React batching or async slot creation can merge pitches. */
export type BufferedGameAction = GameAction & { at: number };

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
  actionBufferRef: React.MutableRefObject<BufferedGameAction[]>,
  { wasAlreadyFinalOnLoad = false, managerControls, captureInput }: UseRxdbGameSyncOptions = {},
): ((saveId: string) => void) => {
  const { dispatch: _d, dispatchLog: _dl, log: renderedLog, ...gameState } = useGameContext();
  const { pitchKey, inning, atBat, gameOver, pendingDecision } = gameState;
  const commands = useSimulationCommandReader();
  const [save] = React.useState(createProgressWriter);
  const [createdSaveId, setCreatedSaveId] = React.useState<string>();

  // Drain at every checkpoint as well as every pitch. A pending prompt, a
  // substitution or a background interruption can be the last event for a slot.
  const flushEvents = React.useEffectEvent((saveId: string) => {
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
        at: a.at,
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
  });

  // A command can advance the PRNG before React publishes its new state.
  // Capture both together and use the latest committed manager settings.
  const checkpoint = React.useEffectEvent(() => {
    const saveId = rxSaveIdRef.current;
    if (!saveId || wasAlreadyFinalOnLoad) return;
    const state = commands?.readLatest() ?? gameState;
    // A slot replacement may still be publishing its new manager settings.
    if (state.gameInstanceId !== gameState.gameInstanceId) return;
    flushEvents(saveId);
    const managerInput = captureInput?.(state);
    const playByPlay = commands?.readLog() ?? renderedLog;
    save(saveId, {
      state,
      rngState: getRngState(),
      ...(playByPlay.length && { playByPlay }),
      ...(managerControls && { managerControls }),
      ...(managerInput && { managerInput }),
    });
  });

  // Background PiP can advance beyond the initial visibility change. A
  // manager prompt or answer can also change without advancing pitchKey.
  const halfKey = inning * 2 + atBat;
  // Mobile reload may finish before a pagehide write. Persist edits here,
  // even when a paused game never advances the pitch clock.
  const input = captureInput?.(gameState);
  const previous = React.useRef({
    halfKey,
    pitchKey,
    pendingDecision,
    createdSaveId,
    managerControls,
    input,
  });
  const { substitutedOut, decisionLog } = gameState;

  React.useEffect(() => {
    const prior = previous.current;
    const saveId = rxSaveIdRef.current;
    const slotOpened = createdSaveId === saveId && createdSaveId !== prior.createdSaveId;
    const samePitchDecision =
      saveId &&
      pitchKey === prior.pitchKey &&
      actionBufferRef.current.some((a) => GAME_EVENT_TYPES.has(a.type));
    if (
      gameOver ||
      (managerControls && managerControls !== prior.managerControls) ||
      input !== prior.input ||
      halfKey !== prior.halfKey ||
      pendingDecision !== prior.pendingDecision ||
      slotOpened ||
      (pitchKey === 1 && prior.pitchKey === 0 && createdSaveId === saveId) ||
      samePitchDecision ||
      (document.hidden && pitchKey !== prior.pitchKey)
    )
      checkpoint();
    else if (saveId && pitchKey !== prior.pitchKey) flushEvents(saveId);
    previous.current = {
      halfKey,
      pitchKey,
      pendingDecision,
      createdSaveId,
      managerControls,
      input,
    };
  }, [
    gameOver,
    halfKey,
    pendingDecision,
    pitchKey,
    substitutedOut,
    decisionLog,
    createdSaveId,
    managerControls,
    input,
    actionBufferRef,
    rxSaveIdRef,
  ]);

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

  // A restored slot takes precedence over a late create. A new slot needs
  // its own snapshot even if the user pauses before the first pitch.
  return React.useCallback(
    (id: string) => {
      if (rxSaveIdRef.current !== null) return;
      rxSaveIdRef.current = id;
      rememberSlot(id);
      setCreatedSaveId(id);
    },
    [rxSaveIdRef],
  );
};
