import type { Strategy } from "@feat/gameplay/context/index";

import type { GameSaveSetup, SaveRecord } from "@storage/types";

export const VALID_STRATEGIES: readonly Strategy[] = [
  "balanced",
  "aggressive",
  "patient",
  "contact",
  "power",
];

/** The header owns team identity and league access. Auto-saves can carry
 * newer exhibition controls alongside the state that prompted the decision. */
export function managerSetupForRestore({ setup, stateSnapshot }: SaveRecord): GameSaveSetup {
  const controls = stateSnapshot?.managerControls;
  if (
    !controls ||
    setup.seasonGameId != null ||
    typeof controls.managerMode !== "boolean" ||
    (controls.managedTeam !== 0 && controls.managedTeam !== 1) ||
    !VALID_STRATEGIES.includes(controls.strategy)
  )
    return setup;

  return {
    ...setup,
    managedTeam: controls.managedTeam,
    managerMode: controls.managerMode,
    strategy: controls.strategy,
    decisionValues: controls.decisionValues ?? setup.decisionValues,
  };
}
