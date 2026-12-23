import * as React from "react";

import type { PitchingRole } from "@feat/gameplay/components/SubstitutionPanel";
import type { GameAction, LogAction, State, Strategy } from "@feat/gameplay/context/index";
import type { ManagerDecisionValues } from "@feat/gameplay/context/managerDecisionValues";
import { DEFAULT_MANAGER_DECISION_VALUES } from "@feat/gameplay/context/managerDecisionValues";
import {
  applyChoices,
  type ManagerChoices,
  throwPitch,
  useIsNewEngineGame,
} from "@feat/gameplay/context/newEngine";

export interface PitchHandlerOptions {
  dispatch: (action: GameAction) => void;
  currentState: State;
  managerMode: boolean;
  strategy: Strategy;
  managedTeam: 0 | 1;
  skipDecision: boolean;
  /** A pinch runner still has to be offered a steal, even while other decisions are skipped. */
  newRunner?: boolean;
  dispatchLog?: (action: LogAction) => void;
  allTeamPitcherRoles?: [Record<string, PitchingRole>, Record<string, PitchingRole>];
  /** Runtime manager decision tuning values. Defaults to DEFAULT_MANAGER_DECISION_VALUES. */
  decisionValues?: ManagerDecisionValues;
}

/** Plays one pitch. Nothing happens until the engine is playing the game on screen. */
export const usePitchDispatch = ({
  dispatch,
  managerMode,
  strategy,
  managedTeam,
  decisionValues = DEFAULT_MANAGER_DECISION_VALUES,
  currentState,
}: PitchHandlerOptions): (() => void) => {
  const isEngineGame = useIsNewEngineGame();
  const { gameInstanceId, gameOver, pendingDecision } = currentState;
  const chosen = JSON.stringify({ managerMode, managedTeam, strategy, decisionValues });
  const choices = React.useMemo(() => JSON.parse(chosen) as ManagerChoices, [chosen]);
  React.useEffect(() => {
    if (isEngineGame) dispatch(applyChoices(choices));
  }, [isEngineGame, gameInstanceId, choices, dispatch]);

  return React.useCallback(() => {
    if (!isEngineGame || gameOver || (managerMode && pendingDecision)) return;
    dispatch(throwPitch(choices));
  }, [choices, dispatch, gameOver, isEngineGame, managerMode, pendingDecision]);
};
