import * as React from "react";

import type { LeftGame, ResumableGame } from "@feat/saves/storage/leftGame";
import { appLog } from "@shared/utils/logger";

import type { GameSaveSetup, SaveRecord } from "@storage/types";

import type { GameAction, State } from "./gameStateTypes";
import type { ManagerDecisionValues } from "./managerDecisionValues";
import type { Strategy } from "./playerTypes";
import type { PlayEvent, SimulationState } from "./playEvents";
import { PLAY_EVENT_BUFFER } from "./playEvents";

/*
 * Where the new engine plugs in. The engine is a chunk of its own, loaded when a game page opens,
 * so nothing here may import it. See engineAdapter/ for the part that does.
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
  /**
   * An answer was given that has to be stored before the game goes on, which `goOn` then does:
   * at once with the pitch that was asked for, or with the next pitch when its time comes.
   */
  readonly answered?: "play" | "wait";
}

/** What is stored with a game besides what the engine knows. */
export interface GameLabels {
  name: string;
  seed: string;
  createdAt: number;
  setup: GameSaveSetup;
}

/** Keeps a game stored while it is played, and keeps it to this tab. */
export interface GameKeeper {
  readonly id: string;
  /** Call it with every new state of the game. */
  keep: (game: NewGame, labels: GameLabels) => void;
  /** Stores the latest state right away. Never rejects. False when that failed. */
  flush: () => Promise<boolean>;
  /** Whether the game was deleted while it was played, as far as writing to it has shown. */
  isGone: () => boolean;
  /** Whether the game is in the database now. */
  exists: () => Promise<boolean>;
  /** What to keep for a page that goes away. Null when the game is over or was deleted. */
  position: (game: NewGame, labels: GameLabels) => LeftGame | null;
  /** Stores what is left and lets go of the game. */
  stop: () => Promise<void>;
  /** Lets go of the game without storing what is left. */
  drop: () => Promise<void>;
  /** After the end, once everything that follows from the result is stored. */
  settle: () => Promise<void>;
}

export type OpenedGame =
  | {
      ok: true;
      game: NewGame;
      labels: GameLabels;
      keeper: GameKeeper;
      /** Its result has been counted, or there is none yet. */
      settled: boolean;
    }
  | { ok: false; why: "elsewhere" | "missing" | "newer" | "damaged" };

/** Told whether the game can be stored: false when it stops working, true when it works again. */
export type OnSaving = (works: boolean) => void;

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
  /**
   * Stores a game that isn't stored yet, and goes on doing so. Returns null for one that was over
   * when it was opened, of which only the last picture is left.
   */
  begin: (game: NewGame, labels: GameLabels, onSaving: OnSaving) => GameKeeper | null;
  /**
   * Turns a game of the old engine into one of this engine, which goes on from where it stands,
   * and stores it in the old one's place. Null when the save is too old to say who plays; it stays
   * as it is then, as it does when this rejects.
   */
  carryOver: (game: ResumableGame) => Promise<ResumableGame | null>;
  /** Opens a stored game, or where this tab left it if that is further. Never rejects. */
  open: (
    save: Pick<SaveRecord, "id"> & Partial<LeftGame>,
    onSaving: OnSaving,
  ) => Promise<OpenedGame>;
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
/** The answer is stored, so the game may go on. Does nothing when it has gone on already. */
export const goOn = (): GameAction => ({ type: "new_engine_go_on" });
/** Puts a game that was opened on the screen. */
export const showNewGame = (payload: NewGame): GameAction => ({
  type: "new_engine_restore",
  payload,
});
const OWN_ACTIONS = ["new_engine_pitch", "new_engine_choices", "new_engine_go_on"];
const SESSION_ACTIONS = ["reset", "setTeams", "restore_game"];

export interface TwoEngineState extends SimulationState {
  /** Set while the game on screen is played by the new engine. */
  newGame: NewGame | null;
  newEngineStartFailed?: boolean;
}

/** Lets a game that asks for it, when its teams are set, be played by the new engine. */
export const withNewEngine =
  (
    screen: (sim: SimulationState, action: GameAction) => SimulationState,
    engineRef: { current: NewEngine | null },
    log: (line: string) => void,
  ) =>
  (sim: TwoEngineState, action: GameAction): TwoEngineState => {
    const { newGame } = sim;
    const engine = engineRef.current;
    if (action.type === "new_engine_restore") {
      const opened = action.payload as NewGame;
      const next = screen(sim, { type: "restore_game", payload: opened.view });
      return { ...next, newGame: opened, game: opened.view, newEngineStartFailed: false };
    }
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
        newEngineStartFailed: false,
      };
    }
    if (OWN_ACTIONS.includes(action.type)) return sim;

    const next: TwoEngineState = {
      ...screen(sim, action),
      newGame: null,
      newEngineStartFailed: false,
    };
    const seed = (action.payload as { newEngineSeed?: number } | undefined)?.newEngineSeed;
    if (action.type !== "setTeams" || seed === undefined || !engine)
      return next.game === sim.game && newGame === null && !sim.newEngineStartFailed ? sim : next;
    try {
      const started = engine.start(next.game, seed);
      return { ...next, newGame: started, game: started.view };
    } catch (error) {
      appLog.error("newEngine: could not start a game", error);
      return { ...sim, newGame: null, newEngineStartFailed: true };
    }
  };

/** Empty for games on the old engine. */
export const PitchNotesContext = React.createContext<readonly PitchNote[]>([]);

export const NewEngineGameContext = React.createContext<NewGame | null>(null);
export const NewEngineStartFailureContext = React.createContext(false);
/** Null where the new engine isn't loaded. */
export const NewEngineContext = React.createContext<NewEngine | null>(null);
/**
 * Stores the game on screen when the player asks for it, and returns the id it is stored under, or
 * null when that failed.
 */
export const SaveNewGameContext = React.createContext<() => Promise<string | null>>(
  async () => null,
);

/**
 * True while the game on screen is played by the new engine. Its state is only a picture of the
 * game for the screens, so it must never be stored as one of today's saves.
 */
export const useIsNewEngineGame = (): boolean => React.useContext(NewEngineGameContext) !== null;
