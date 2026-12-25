import { drawDivisions } from "@blipit/league";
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
    masterSeed: state.masterSeed.trim(),
    autogenSubSeed: state.autogenSeed,
    version: autogenVersionFor(seasonFormatOf(state).teams),
  };
}

/**
 * The leagues and divisions this setup will make. Their `teamIds` are places in the season as text,
 * because the generated teams have no ids yet.
 */
export function plannedDivisions(state: WizardState): ReturnType<typeof drawDivisions> {
  const places = Array.from({ length: seasonFormatOf(state).teams }, (_, i) => String(i));
  return drawDivisions(places, {
    masterSeed: state.masterSeed.trim(),
    dhEnabled: true,
    setup: state.divisionSetup,
  });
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
