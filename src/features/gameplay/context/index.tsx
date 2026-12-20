import * as React from "react";

import type { ContextValue, GameAction, State } from "./gameStateTypes";
import { createFreshGameState } from "./initialState";
import type { LogAction } from "./logReducer";
import { logReducer } from "./logReducer";
import reducer from "./reducer";
import type { SimulationEvent } from "./simulationEvents";
import { observeReduction } from "./simulationEvents";

export type { DecisionType, OnePitchModifier } from "./decisionTypes";
export type { PitcherLogEntry, PlayLogEntry, StrikeoutEntry } from "./gameLogTypes";
export type { ContextValue, GameAction, State } from "./gameStateTypes";
export type { LogAction } from "./logReducer";
export type {
  Handedness,
  PinchHitterCandidate,
  PlayerCustomization,
  ResolvedPlayerMods,
  Strategy,
  TeamCustomPlayerOverrides,
} from "./playerTypes";

export const GameContext = React.createContext<ContextValue | undefined>(undefined);

/** Deliberately separate from GameContext: ephemeral events must never be spread into saved State. */
const SimulationEventContext = React.createContext<SimulationEvent | null>(null);
export const useSimulationEvent = (): SimulationEvent | null =>
  React.useContext(SimulationEventContext);

const EMPTY_EVENTS: readonly SimulationEvent[] = [];
const SimulationEventsContext = React.createContext<readonly SimulationEvent[]>(EMPTY_EVENTS);
/** Ordered events published in the latest React batch, including AI decisions
 * preceding the pitch. Consumers deduplicate with sequence; not replay history. */
export const useSimulationEvents = (): readonly SimulationEvent[] =>
  React.useContext(SimulationEventsContext);
// Each normal tick issues at most a few commands. Bound even synthetic batches
// of thousands of commands, so unmounted or slow views never build a backlog.
const MAX_PUBLICATION_EVENTS = 8;
type GamePublication = Parameters<typeof observeReduction>[1] & {
  events: readonly SimulationEvent[];
  restoreVersion: number;
};

/** A timer can fire while React is still publishing the last command. Read from the
 * command boundary rather than a stale render closure. Null means yield this tick. */
interface SimulationCommandReader {
  /** Changes even when restoring the same game and pitch. Never persisted. */
  readonly restoreVersion: number;
  readForPitch: () => State | null;
  readLatest: () => State;
  readLog: () => string[];
}
const SimulationCommandContext = React.createContext<SimulationCommandReader | null>(null);
export const useSimulationCommandReader = (): SimulationCommandReader | null =>
  React.useContext(SimulationCommandContext);

export const useGameContext = (): ContextValue => {
  const ctx = React.useContext(GameContext);
  if (!ctx) throw new Error("useGameContext must be used within GameProviderWrapper");
  return ctx;
};

const initialState: State = createFreshGameState(["A", "B"]);

export const GameProviderWrapper: React.FunctionComponent<{
  children?: React.ReactNode;
  /** The authoritative pitch before this command, including earlier commands in the same batch. */
  onDispatch?: (action: GameAction, at: number) => void;
  announcePreprocessor?: (text: string) => string;
  /** Typed commentary consumes committed SimulationEvents and owns gameplay speech. */
  typedCommentary?: boolean;
}> = ({ children, onDispatch, announcePreprocessor, typedCommentary = false }) => {
  // Both legacy reducers perform side effects (seeded RNG and narration). Execute
  // each command exactly once outside React's replayable render/reducer phase.
  // Publish concrete snapshots, never side-effecting React updater functions.
  const [logState, setLogState] = React.useState<{ announcements: string[] }>({
    announcements: [],
  });
  const logRef = React.useRef(logState);
  const typedCommentaryRef = React.useRef(typedCommentary);
  typedCommentaryRef.current = typedCommentary;
  const dispatchLogger = React.useCallback((action: LogAction) => {
    // Always retain the original accessible/canonical log. Only one source is
    // allowed to speak: legacy logs or the typed commentary director.
    const next = logReducer(logRef.current, action, !typedCommentaryRef.current);
    logRef.current = next;
    setLogState(next);
  }, []);

  // Use a ref so the wrapped dispatch is stable even if onDispatch identity changes.
  const onDispatchRef = React.useRef(onDispatch);
  onDispatchRef.current = onDispatch;

  // Use a ref so the preprocessor is always-current without re-creating the wrapper.
  const preprocessorRef = React.useRef(announcePreprocessor);
  preprocessorRef.current = announcePreprocessor;

  // Stable injecting dispatcher: reads preprocessorRef on every call, composing
  // with any action-level preprocessor, then forwards to dispatchLogger.
  // Stored in a ref so the *same function identity* is passed to reducer(...)
  // (which captures it at initialization) AND exposed as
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

  const reduceGame = React.useRef(reducer(injectingDispatch)).current;
  const [observedGame, setObservedGame] = React.useState<GamePublication>({
    state: initialState,
    latestEvent: null,
    sequence: 0,
    events: EMPTY_EVENTS,
    restoreVersion: 0,
  });
  const gameRef = React.useRef(observedGame);
  const publishedRef = React.useRef(observedGame);
  const { state, latestEvent, events } = observedGame;

  // Passive effects in descendants (including snapshot persistence) must see
  // the RNG and state of the same command. Instant autoplay may yield a timer
  // tick under load instead of advancing over an unpublished snapshot.
  React.useEffect(() => {
    publishedRef.current = observedGame;
  }, [observedGame]);

  const commandReader = React.useMemo<SimulationCommandReader>(
    () => ({
      restoreVersion: observedGame.restoreVersion,
      readForPitch: () => (gameRef.current === publishedRef.current ? gameRef.current.state : null),
      readLatest: () => gameRef.current.state,
      readLog: () => logRef.current.announcements,
    }),
    [observedGame.restoreVersion],
  );

  const dispatch: React.Dispatch<GameAction> = React.useCallback(
    (action) => {
      const previous = gameRef.current;
      const next = observeReduction(reduceGame, previous, action);
      if (next === previous) return;
      // A rejected command (for example a duplicate substitution) never entered the game.
      onDispatchRef.current?.(action, previous.state.pitchKey);
      let events = previous === publishedRef.current ? EMPTY_EVENTS : previous.events;
      if (!next.latestEvent)
        events = EMPTY_EVENTS; // lifecycle transition clears old cues
      else if (next.sequence !== previous.sequence) {
        events = [...events, next.latestEvent].slice(-MAX_PUBLICATION_EVENTS);
      }
      // Clear the previous game's lines even when loading a legacy snapshot
      // that has no display history to restore.
      const restoring = action.type === "restore_game";
      if (restoring) dispatchLogger({ type: "reset" });
      const restoreVersion = previous.restoreVersion + (restoring ? 1 : 0);
      const publication = { ...next, events, restoreVersion };
      gameRef.current = publication;
      setObservedGame(publication);
    },
    [dispatchLogger, reduceGame],
  );

  return (
    <GameContext.Provider
      value={{
        ...state,
        dispatch,
        log: logState.announcements,
        dispatchLog: injectingDispatch,
      }}
    >
      <SimulationEventContext.Provider value={latestEvent}>
        <SimulationEventsContext.Provider value={events}>
          <SimulationCommandContext.Provider value={commandReader}>
            {children}
          </SimulationCommandContext.Provider>
        </SimulationEventsContext.Provider>
      </SimulationEventContext.Provider>
    </GameContext.Provider>
  );
};
