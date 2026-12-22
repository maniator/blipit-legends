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

/** A game on the new engine. Only the engine's side knows what else is in it. */
export interface NewGame {
  /** The game as today's screens read it. */
  readonly view: State;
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

export const NewEngineGameContext = React.createContext(false);

/**
 * True while the game on screen is played by the new engine. Its state is only a picture of the
 * game for the screens, so it must never be stored as one of today's saves or results.
 */
export const useIsNewEngineGame = (): boolean => React.useContext(NewEngineGameContext);
