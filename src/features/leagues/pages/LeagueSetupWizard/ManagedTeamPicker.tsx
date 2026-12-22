import * as React from "react";

import {
  type ManagedTeam,
  ownTeamIds,
  type WizardAction,
  type WizardState,
} from "@feat/leagues/wizard/wizardReducer";

import { FieldHint, TeamFieldset, TeamGrid, TeamLegend, TeamOption } from "./styles";
import { useSeasonTeamNames } from "./useSeasonTeamNames";

interface Props {
  state: WizardState;
  dispatch: React.Dispatch<WizardAction>;
  ownTeams: Array<{ id: string; name: string }>;
}

/** Every team of the new season, to choose the one to manage, or none. */
const ManagedTeamPicker: React.FunctionComponent<Props> = ({ state, dispatch, ownTeams }) => {
  const names = useSeasonTeamNames(state, ownTeams);
  const ownIds = ownTeamIds(state);

  const options: Array<{ key: string; name: string; managedTeam: ManagedTeam }> = [
    ...names.map((name, place) => {
      const index = place - ownIds.length;
      return index < 0
        ? { key: ownIds[place], name, managedTeam: { kind: "own", teamId: ownIds[place] } as const }
        : { key: `generated-${index}`, name, managedTeam: { kind: "generated", index } as const };
    }),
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
