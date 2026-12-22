import type { DecisionType } from "./decisionTypes";
import type { State } from "./gameStateTypes";
import type { ManagerDecisionValues } from "./managerDecisionValues";
import { getDefaultDecisionValues } from "./managerDecisionValues";

/**
 * Detects a tactic the *fielding* team's manager can choose before this pitch.
 *
 * Batting-side tactics live in `detectDecision`. The two are separate because
 * they belong to different managers: callers must pass the result of this
 * function to whoever manages the team in the field, never to the batting side.
 *
 * An intentional walk is available late in a close game with first base open,
 * a runner in scoring position and two outs.
 */
export const detectFieldingDecision = (
  state: State,
  decisionValues: ManagerDecisionValues = getDefaultDecisionValues(),
): Extract<DecisionType, { kind: "ibb" }> | null => {
  if (state.gameOver || state.suppressNextDecision || !decisionValues.ibbEnabled) return null;

  const { baseLayout, outs, inning, score, atBat } = state;
  const battingTeamLead = score[atBat] - score[1 - atBat];
  const available =
    !baseLayout[0] &&
    Boolean(baseLayout[1] || baseLayout[2]) &&
    outs === 2 &&
    inning >= 7 &&
    // Close game, and the defense is not already trailing by 2+: a free
    // baserunner on top of a deficit stacks bad outcomes against it.
    battingTeamLead >= -2 &&
    battingTeamLead <= 1;

  return available ? { kind: "ibb" } : null;
};
