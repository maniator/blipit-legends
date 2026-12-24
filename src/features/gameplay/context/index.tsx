import * as React from "react";

import type { ContextValue, GameAction, State } from "./gameStateTypes";
import { createFreshGameState } from "./initialState";
import type { LogAction } from "./logReducer";
import { logReducer } from "./logReducer";
import type { NewEngine, PitchNote } from "./newEngine";
import {
  NewEngineContext,
  NewEngineGameContext,
  PitchNotesContext,
  withNewEngine,
} from "./newEngine";
import type { PlayEvent } from "./playEvents";
import { withPlayEvents } from "./playEvents";
import reducer from "./reducer";

export type { DecisionType, OnePitchModifier } from "./decisionTypes";
export type { PitcherLogEntry, PlayLogEntry, StrikeoutEntry } from "./gameLogTypes";
export type { ContextValue, GameAction, State } from "./gameStateTypes";
export type { LogAction } from "./logReducer";
export type { PitchLocation, PitchRecord, RecordedPitchOutcome } from "./pitchLocation";
export type {
  Handedness,
  PinchHitterCandidate,
  PlayerCustomization,
  ResolvedPlayerMods,
  Strategy,
  TeamCustomPlayerOverrides,
} from "./playerTypes";
export type { PlayEvent } from "./playEvents";

export const GameContext = React.createContext<ContextValue | undefined>(undefined);

export const useGameContext = (): ContextValue => {
  const ctx = React.useContext(GameContext);
  if (!ctx) throw new Error("useGameContext must be used within GameProviderWrapper");
  return ctx;
};

const AuthoritativeGameContext = React.createContext<ContextValue | undefined>(undefined);

/**
 * What the simulator knows right now, even while a broadcast is still acting it out.
 * Use it for anything that persists or resumes the game; use `useGameContext` for display.
 */
export const useAuthoritativeGameContext = (): ContextValue => {
  const ctx = React.useContext(AuthoritativeGameContext);
  const shown = useGameContext();
  return ctx ?? shown;
};

const PlayEventsContext = React.createContext<PlayEvent[]>([]);

/** Recent typed simulation events, oldest first. Empty outside a GameProviderWrapper. */
export const usePlayEvents = (): PlayEvent[] => React.useContext(PlayEventsContext);

const NO_NOTES: readonly PitchNote[] = [];
const initialState: State = createFreshGameState(["A", "B"]);

export const GameProviderWrapper: React.FunctionComponent<{
  children?: React.ReactNode;
  onDispatch?: (action: GameAction) => void;
  announcePreprocessor?: (text: string) => string;
  /** The engine used to play the game. Omitted by tests that only build screen state. */
  newEngine?: NewEngine | null;
}> = ({ children, onDispatch, announcePreprocessor, newEngine = null }) => {
  const [logState, dispatchLogger] = React.useReducer(logReducer, { announcements: [] });

  // Use a ref so the wrapped dispatch is stable even if onDispatch identity changes.
  const onDispatchRef = React.useRef(onDispatch);
  onDispatchRef.current = onDispatch;

  // Use a ref so the preprocessor is always-current without re-creating the wrapper.
  const preprocessorRef = React.useRef(announcePreprocessor);
  preprocessorRef.current = announcePreprocessor;

  // Stable injecting dispatcher: reads preprocessorRef on every call, composing
  // with any action-level preprocessor, then forwards to dispatchLogger.
  // Stored in a ref so the *same function identity* is passed to reducer(...)
  // (which captures it once at useReducer initialization) AND exposed as
  // dispatchLog — ensuring all log paths (game reducer + external callers) go
  // through the preprocessor.
  const injectingDispatch = React.useRef<React.Dispatch<LogAction>>((action: LogAction) => {
    if (action.type !== "log") {
      dispatchLogger(action);
      return;
    }
    const globalPre = preprocessorRef.current;
    const actionPre = action.preprocessor;
    let combined = actionPre ?? globalPre;
    if (globalPre && actionPre) {
      combined = (t: string) => actionPre(globalPre(t));
    }
    dispatchLogger({ ...action, preprocessor: combined });
  }).current;

  const newEngineRef = React.useRef(newEngine);
  newEngineRef.current = newEngine;

  const [{ game: state, events, newGame }, rawDispatch] = React.useReducer(
    withNewEngine(withPlayEvents(reducer(injectingDispatch)), newEngineRef, (line) =>
      injectingDispatch({ type: "log", payload: line }),
    ),
    { game: initialState, events: [], nextSeq: 1, newGame: null },
  );

  const dispatch: React.Dispatch<GameAction> = React.useCallback((action) => {
    onDispatchRef.current?.(action);
    rawDispatch(action);
  }, []);

  const value: ContextValue = {
    ...state,
    dispatch,
    log: logState.announcements,
    dispatchLog: injectingDispatch,
  };

  return (
    <AuthoritativeGameContext.Provider value={value}>
      <GameContext.Provider value={value}>
        <PlayEventsContext.Provider value={events}>
          <NewEngineContext.Provider value={newEngine}>
            <NewEngineGameContext.Provider value={newGame}>
              <PitchNotesContext.Provider value={newGame?.notes ?? NO_NOTES}>
                {children}
              </PitchNotesContext.Provider>
            </NewEngineGameContext.Provider>
          </NewEngineContext.Provider>
        </PlayEventsContext.Provider>
      </GameContext.Provider>
    </AuthoritativeGameContext.Provider>
  );
};
