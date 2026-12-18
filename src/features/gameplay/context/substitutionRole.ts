import type { State } from "./gameStateTypes";
import { resolveGameMatchup } from "./rosterSelectors";
import type { SimulationOutcome } from "./simulationEvents";

type Change = Extract<SimulationOutcome, { kind: "substitution" }>;
export type SubstitutionRole = "pitcher" | "runner" | "batter" | "defense" | "lineup";

/** A lineup edit is only a pinch hit or run if that on-field identity changed. */
export function getSubstitutionRole(
  outcome: Change,
  before: State,
  after: State,
): SubstitutionRole {
  if (outcome.substitution === "pitcher") return "pitcher";
  if (before.atBat !== outcome.team) return "defense";
  const base = before.baseRunnerIds.indexOf(outcome.playerOutId);
  if (base >= 0 && before.baseLayout[base] && after.baseRunnerIds[base] === outcome.playerInId)
    return "runner";
  if (
    resolveGameMatchup(before).batterId === outcome.playerOutId &&
    resolveGameMatchup(after).batterId === outcome.playerInId
  )
    return "batter";
  return "lineup";
}
