/**
 * Plays complete seeded games in-process through the real pitch pipeline and
 * reducer, with the AI managing both sides. No browser, no timers.
 */
import {
  makeAiPitchingDecision,
  makeAiStrategyDecision,
  makeAiTacticalDecision,
} from "@feat/gameplay/context/aiManager";
import { detectFieldingDecision } from "@feat/gameplay/context/fieldingDecision";
import type { GameAction, State } from "@feat/gameplay/context/gameStateTypes";
import { createFreshGameState } from "@feat/gameplay/context/initialState";
import type { LogAction } from "@feat/gameplay/context/logReducer";
import { resolvePitch } from "@feat/gameplay/context/pitchResolutionPipeline";
import type { Strategy } from "@feat/gameplay/context/playerTypes";
import reducerFactory, { detectDecision } from "@feat/gameplay/context/reducer";
import { reinitSeed } from "@shared/utils/rng";

const MAX_TICKS = 50_000;
const PITCH_REPLACING_ACTIONS = ["steal_attempt", "bunt_attempt", "intentional_walk"];

/** One reducer step: the action, and the state on either side of it. */
export interface SimulatedStep {
  before: State;
  action: GameAction;
  after: State;
  /** Play-by-play lines this step produced. */
  logs: string[];
}

export interface SimulateGameOptions {
  seed: number;
  teams?: [string, string];
  /** Payload for `setTeams`. Omit it for stock teams. */
  setup?: Record<string, unknown>;
  pitcherRoles?: [Record<string, string>, Record<string, string>];
  /** Overrides the AI's batting strategy for both teams. */
  strategy?: Strategy;
  /** Called after every action, for example to check invariants. */
  onStep?: (step: SimulatedStep) => void;
}

export interface SimulatedGame {
  state: State;
  logs: string[];
}

export const simulateGame = ({
  seed,
  teams = ["Away", "Home"],
  setup,
  pitcherRoles = [{}, {}],
  strategy,
  onStep,
}: SimulateGameOptions): SimulatedGame => {
  reinitSeed(seed.toString(36));

  const logs: string[] = [];
  const reducer = reducerFactory((action: LogAction) => {
    if (action.type === "log" && action.payload) logs.push(action.payload);
  });
  let state = createFreshGameState(teams);

  const dispatch = (action: GameAction): void => {
    const before = state;
    const logStart = logs.length;
    state = reducer(state, action);
    onStep?.({ before, action, after: state, logs: logs.slice(logStart) });
  };

  dispatch({ type: "setTeams", payload: setup ?? { teams } });

  for (let tick = 0; !state.gameOver; tick++) {
    if (tick >= MAX_TICKS) throw new Error(`Game with seed ${seed} never finished`);

    const pitchingTeam = (1 - state.atBat) as 0 | 1;
    if (state.balls === 0 && state.strikes === 0) {
      const change = makeAiPitchingDecision(state, pitchingTeam, pitcherRoles[pitchingTeam]);
      if (change.kind === "pitching_change") {
        dispatch({
          type: "make_substitution",
          payload: {
            teamIdx: change.teamIdx,
            kind: "pitcher",
            pitcherIdx: change.pitcherIdx,
            reason: change.reasonText,
          },
        });
      }
    }

    const battingStrategy = strategy ?? makeAiStrategyDecision(state, state.atBat);
    if (state.suppressNextDecision) {
      dispatch({ type: "clear_suppress_decision" });
    } else {
      const decision =
        detectFieldingDecision(state) ?? detectDecision(state, battingStrategy, true);
      if (decision) {
        const choice = makeAiTacticalDecision(state, decision);
        if (choice.kind === "tactical") {
          dispatch({ type: choice.actionType, payload: choice.payload });
          if (decision.kind === "pinch_hitter" && choice.actionType === "make_substitution") {
            dispatch({ type: "set_pinch_hitter_strategy", payload: "contact" });
          }
          if (PITCH_REPLACING_ACTIONS.includes(choice.actionType)) continue;
        } else {
          dispatch({ type: "skip_decision" });
        }
      }
    }

    resolvePitch({
      currentState: state,
      effectiveStrategy: state.pinchHitterStrategy ?? battingStrategy,
      onePitchMod: state.onePitchModifier,
      dispatch,
    });
  }

  return { state, logs };
};
