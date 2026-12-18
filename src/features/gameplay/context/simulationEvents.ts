import type { PitchType } from "@feat/gameplay/constants/pitchTypes";
import { Hit } from "@shared/constants/hitTypes";

import type { GameAction, State } from "./gameStateTypes";

/** Authoritative, structured observations from the selected simulation branch.
 * They do not decide outcomes and never consume randomness. */
export type ContactShape = "ground" | "line" | "fly" | "deep" | "pop";

export type BattedOutcome = {
  kind:
    | "single"
    | "double"
    | "triple"
    | "home-run"
    | "groundout"
    | "flyout"
    | "double-play"
    | "fielder-choice";
  contact: ContactShape;
  pitchType?: PitchType;
  bunt?: boolean;
  sacrificeBunt?: boolean;
  /** First/second/third base targeted by an explicitly resolved force play. */
  forceBase?: 1 | 2 | 3;
};

export type SimulationOutcome =
  | {
      kind: "ball" | "called-strike" | "swinging-strike" | "strikeout" | "foul";
      pitchType?: PitchType;
      swung: boolean;
    }
  | { kind: "walk"; pitchType?: PitchType; intentional: boolean }
  | BattedOutcome
  | { kind: "steal" | "caught-stealing"; targetBase: 2 | 3 }
  | { kind: "shift"; shifted: boolean }
  | {
      kind: "substitution";
      team: 0 | 1;
      playerInId: string;
      playerOutId: string;
      substitution: "batter" | "pitcher";
    };

export type ReportSimulationOutcome = (outcome: SimulationOutcome) => void;
export type ReportBattedOutcome = (outcome: BattedOutcome) => void;

export const BATTED_HIT_KIND = {
  [Hit.Single]: "single",
  [Hit.Double]: "double",
  [Hit.Triple]: "triple",
  [Hit.Homerun]: "home-run",
} as const;

/** Ephemeral event associated atomically with its exact before/after game state.
 * Never add this to State, ContextValue, RxDB collections, or save fingerprints. */
export interface SimulationEvent {
  readonly sequence: number;
  readonly outcome: SimulationOutcome;
  readonly before: State;
  readonly after: State;
}

interface ObservedGame {
  state: State;
  latestEvent: SimulationEvent | null;
  sequence: number;
}

type ObservedReducer = (
  state: State,
  action: GameAction,
  report?: ReportSimulationOutcome,
) => State;

/** The wrapper collects only the selected outcome; existing reducer/log effects and PRNG order are unchanged. */
export function observeReduction(
  reduce: ObservedReducer,
  observed: ObservedGame,
  action: GameAction,
): ObservedGame {
  let outcome: SimulationOutcome | undefined;
  const next = reduce(observed.state, action, (value) => {
    outcome = value;
  });
  if (["reset", "restore_game", "setTeams", "nextInning"].includes(action.type)) {
    return { state: next, latestEvent: null, sequence: observed.sequence };
  }
  if (!outcome) return next === observed.state ? observed : { ...observed, state: next };
  const sequence = observed.sequence + 1;
  return {
    state: next,
    sequence,
    latestEvent: { sequence, outcome, before: observed.state, after: next },
  };
}
