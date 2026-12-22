import * as React from "react";

import { namesOfGeneratedTeams } from "@feat/customTeams/storage/generatedTeams";
import { generateSeasonTeams } from "@feat/league/autogen/generateSeasonTeams";
import { seasonTeamsRecipe } from "@feat/leagues/wizard/seasonTeams";
import type { ManagedTeam, WizardAction, WizardState } from "@feat/leagues/wizard/wizardReducer";
import { appLog } from "@shared/utils/logger";

import { getDb } from "@storage/db";

import { FieldHint, TeamFieldset, TeamGrid, TeamLegend, TeamOption } from "./styles";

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
      .catch((err: unknown) => appLog.warn("[ManagedTeamPicker] could not check names:", err));
    return () => {
      cancelled = true;
    };
  }, [generated, selectedTeamIds]);

  return final?.of === generated ? final.names : plainNames;
};

interface Props {
  state: WizardState;
  dispatch: React.Dispatch<WizardAction>;
  ownTeams: Array<{ id: string; name: string }>;
}

/** Every team of the new season, to choose the one to manage, or none. */
const ManagedTeamPicker: React.FunctionComponent<Props> = ({ state, dispatch, ownTeams }) => {
  const generatedNames = useGeneratedTeamNames(state);
  const ownNames = new Map(ownTeams.map(({ id, name }) => [id, name]));
  const ownIds = state.teamMode === "allAutogen" ? [] : state.selectedTeamIds;

  const options: Array<{ key: string; name: string; managedTeam: ManagedTeam }> = [
    ...ownIds.map((teamId) => ({
      key: teamId,
      // The teams are still loading right after a reload.
      name: ownNames.get(teamId) ?? "…",
      managedTeam: { kind: "own", teamId } as const,
    })),
    ...generatedNames.map((name, index) => ({
      key: `generated-${index}`,
      name,
      managedTeam: { kind: "generated", index } as const,
    })),
    { key: "nobody", name: "Nobody, just watch", managedTeam: { kind: "nobody" } },
  ];
  const chosen = JSON.stringify(state.managedTeam);

  return (
    <TeamFieldset data-testid="managed-team-options">
      <TeamLegend>Which team will you manage?</TeamLegend>
      <TeamGrid>
        {options.map(({ key, name, managedTeam }) => (
          <TeamOption key={key}>
            <input
              type="radio"
              name="managedTeam"
              checked={chosen === JSON.stringify(managedTeam)}
              onChange={() => dispatch({ type: "SET_MANAGED_TEAM", managedTeam })}
            />
            <span>{name}</span>
          </TeamOption>
        ))}
      </TeamGrid>
      {state.managedTeam?.kind === "nobody" && (
        <FieldHint>You can still pick a team on the season page later.</FieldHint>
      )}
    </TeamFieldset>
  );
};

export default ManagedTeamPicker;
