import { autogenVersionFor } from "@feat/league/autogen/generateLeagueTeams";
import type { SeasonTeamsRecipe } from "@feat/league/autogen/generateSeasonTeams";

import { parityFromSlider } from "./parityFromSlider";
import { generatedTeamCount, seasonFormatOf, type WizardState } from "./wizardReducer";

/** What to generate for this setup, or null when the player brings all teams. */
export function seasonTeamsRecipe(state: WizardState): SeasonTeamsRecipe | null {
  const count = generatedTeamCount(state);
  if (count === 0) return null;
  return {
    count,
    theme: state.autogenTheme,
    parity: parityFromSlider(state.autogenParity),
    masterSeed: state.masterSeed,
    autogenSubSeed: state.autogenSeed,
    version: autogenVersionFor(seasonFormatOf(state).teams),
  };
}

/** The id of the team to manage. `teamIds` are the player's own teams, then the generated ones. */
export function managedTeamId(
  { managedTeam, selectedTeamIds }: WizardState,
  teamIds: string[],
): string | null {
  if (managedTeam?.kind === "own") return managedTeam.teamId;
  if (managedTeam?.kind === "generated") {
    return teamIds[selectedTeamIds.length + managedTeam.index] ?? null;
  }
  return null;
}
