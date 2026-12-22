import * as React from "react";

import { appLog } from "@shared/utils/logger";

import type { GameAction, State } from "./gameStateTypes";
import type { ManagerDecisionValues } from "./managerDecisionValues";
import type { Strategy } from "./playerTypes";
import type { PlayEvent, SimulationState } from "./playEvents";
import { PLAY_EVENT_BUFFER } from "./playEvents";

/*
 * Where the new engine plugs in. The engine itself is loaded only when it is switched on, so
 * nothing here may import it. See engineAdapter/ for the part that does.
 */

/** What the person in charge has set in the controls. Part of every pitch. */
export interface ManagerChoices {
  managerMode: boolean;
  managedTeam: 0 | 1;
  strategy: Strategy;
  decisionValues: ManagerDecisionValues;
}

/** A spot at the plate. The strike zone runs from -1 to 1 both ways; x grows toward first base. */
interface PlateSpot {
  x: number;
  y: number;
}

/** What went into one pitch, for whoever tries out the new engine. Never part of a rule. */
export interface PitchNote {
  /** The `pitchKey` of the game before this pitch. */
  pitchKey: number;
  batter: string;
  pitch: string;
  milesPerHour: number;
  /** Where the batter thought it would cross, and where it did. */
  seen: PlateSpot;
  crossed: PlateSpot;
  /** Null for a pitch that was let go. `lateMs` is negative for an early swing. */
  swing: { bunt: true } | { bunt: false; lateMs: number; aim: PlateSpot } | null;
  /** The umpire's call, or what the swing came to. */
  result: "ball" | "calledStrike" | "swingingStrike" | "foul" | "inPlay" | "hitBatter";
  /** How a ball that was put in play left the bat. */
  offTheBat: { milesPerHour: number; degreesUp: number } | null;
}

/** A game on the new engine. Only the engine's side knows what else is in it. */
export interface NewGame {
  /** The game as today's screens read it. */
  readonly view: State;
  /** The latest pitches, oldest first. */
  readonly notes: readonly PitchNote[];
}

type Unnumbered<T> = T extends unknown ? Omit<T, "seq"> : never;
export type UnnumberedPlayEvent = Unnumbered<PlayEvent>;

export interface NewGameStep {
  game: NewGame;
  /** Play-by-play, oldest first. */
  lines: string[];
  events: UnnumberedPlayEvent[];
}

export interface NewEngine {
  /** Starts a game from the state that `setTeams` made. Throws when the teams can't play. */
  start: (state: State, seed: number) => NewGame;
  act: (game: NewGame, action: GameAction) => NewGameStep;
}

/** Plays on until the next pitch is over or a manager has to decide something. */
export const throwPitch = (payload: ManagerChoices): GameAction => ({
  type: "new_engine_pitch",
  payload,
});
/** Tells the engine about a changed setting without playing on. */
export const applyChoices = (payload: ManagerChoices): GameAction => ({
  type: "new_engine_choices",
  payload,
});
const OWN_ACTIONS = ["new_engine_pitch", "new_engine_choices"];
const SESSION_ACTIONS = ["reset", "setTeams", "restore_game"];

export interface TwoEngineState extends SimulationState {
  /** Set while the game on screen is played by the new engine. */
  newGame: NewGame | null;
}

/** Lets a game that asks for it, when its teams are set, be played by the new engine. */
export const withNewEngine =
  (
    classic: (sim: SimulationState, action: GameAction) => SimulationState,
    engineRef: { current: NewEngine | null },
    log: (line: string) => void,
  ) =>
  (sim: TwoEngineState, action: GameAction): TwoEngineState => {
    const { newGame } = sim;
    const engine = engineRef.current;
    if (engine && newGame && !SESSION_ACTIONS.includes(action.type)) {
      const step = engine.act(newGame, action);
      if (step.game === newGame) return sim;
      step.lines.forEach((line) => log(line));
      const events = step.events.map((event, i) => ({ ...event, seq: sim.nextSeq + i }));
      return {
        newGame: step.game,
        game: step.game.view,
        events: [...sim.events, ...events].slice(-PLAY_EVENT_BUFFER),
        nextSeq: sim.nextSeq + events.length,
      };
    }
    if (OWN_ACTIONS.includes(action.type)) return sim;

    const next: TwoEngineState = { ...classic(sim, action), newGame: null };
    const seed = (action.payload as { newEngineSeed?: number } | undefined)?.newEngineSeed;
    if (action.type !== "setTeams" || seed === undefined || !engine)
      return next.game === sim.game && newGame === null ? sim : next;
    try {
      const started = engine.start(next.game, seed);
      return { ...next, newGame: started, game: started.view };
    } catch (error) {
      appLog.error("The new engine can't play these teams, so today's engine does:", error);
      return next;
    }
  };

/** Empty for games on today's engine. */
export const PitchNotesContext = React.createContext<readonly PitchNote[]>([]);

export const NewEngineGameContext = React.createContext(false);

/**
 * True while the game on screen is played by the new engine. Its state is only a picture of the
 * game for the screens, so it must never be stored as one of today's saves or results.
 */
export const useIsNewEngineGame = (): boolean => React.useContext(NewEngineGameContext);
