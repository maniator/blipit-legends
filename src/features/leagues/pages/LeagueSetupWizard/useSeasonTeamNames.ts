import * as React from "react";

import { namesOfGeneratedTeams } from "@feat/customTeams/storage/generatedTeams";
import { generateSeasonTeams } from "@feat/league/autogen/generateSeasonTeams";
import { seasonTeamsRecipe } from "@feat/leagues/wizard/seasonTeams";
import { ownTeamIds, type WizardState } from "@feat/leagues/wizard/wizardReducer";
import { appLog } from "@shared/utils/logger";

import { getDb } from "@storage/db";

/** The teams this setup will generate, by the names they will get. */
const useGeneratedTeamNames = (state: WizardState): string[] => {
  const { selectedTeamIds } = state;
  // Generating rosters takes a moment, and typing the season's name changes the state too.
  const recipeKey = JSON.stringify(seasonTeamsRecipe(state));
  const generated = React.useMemo(() => {
    const recipe = JSON.parse(recipeKey) as ReturnType<typeof seasonTeamsRecipe>;
    return recipe ? generateSeasonTeams(recipe) : [];
  }, [recipeKey]);
  const plainNames = React.useMemo(
    () => generated.map(({ city, name }) => `${city} ${name}`),
    [generated],
  );

  // A team gets a number when an earlier season has one of the same name.
  const [final, setFinal] = React.useState<{ of: typeof generated; names: string[] } | null>(null);
  React.useEffect(() => {
    let cancelled = false;
    getDb()
      .then((db) => namesOfGeneratedTeams(db, generated, selectedTeamIds))
      .then((names) => {
        if (!cancelled) setFinal({ of: generated, names });
      })
      // Creating the season runs into the same problem and tells the player.
      .catch((err: unknown) => appLog.warn("[LeagueSetupWizard] could not check names:", err));
    return () => {
      cancelled = true;
    };
  }, [generated, selectedTeamIds]);

  return final?.of === generated ? final.names : plainNames;
};

/** The names of all teams of the new season: the player's own, then the generated ones. */
export const useSeasonTeamNames = (
  state: WizardState,
  ownTeams: Array<{ id: string; name: string }>,
): string[] => {
  const generatedNames = useGeneratedTeamNames(state);
  const ownNames = new Map(ownTeams.map(({ id, name }) => [id, name]));
  // The teams are still loading right after a reload.
  return [...ownTeamIds(state).map((id) => ownNames.get(id) ?? "…"), ...generatedNames];
};
