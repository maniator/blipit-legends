import * as React from "react";

import { customTeamToDisplayName } from "@feat/customTeams/adapters/customTeamAdapter";

import type { TeamWithRoster } from "@storage/types";

import {
  FieldGroup,
  FieldLabel,
  ManageTeamsButton,
  MatchupHint,
  SectionLabel,
  Select,
} from "../../styles";

type Props = {
  teams: TeamWithRoster[];
  awayTeamId: string;
  homeTeamId: string;
  onAwayChange: (id: string) => void;
  onHomeChange: (id: string) => void;
  onManageTeams?: () => void;
};

const CustomTeamMatchup: React.FunctionComponent<Props> = ({
  teams,
  awayTeamId,
  homeTeamId,
  onAwayChange,
  onHomeChange,
  onManageTeams,
}) => {
  const setupHint = (
    <FieldGroup>
      <SectionLabel>Custom Teams</SectionLabel>
      <MatchupHint>
        {teams.length === 0
          ? "No custom teams yet. Create or import two teams to play."
          : "Create or import one more team to play."}
      </MatchupHint>
      {onManageTeams && (
        <ManageTeamsButton type="button" onClick={onManageTeams}>
          Go to Manage Teams
        </ManageTeamsButton>
      )}
    </FieldGroup>
  );
  if (teams.length === 0) return setupHint;

  return (
    <>
      {teams.length === 1 && setupHint}
      <FieldGroup>
        <FieldLabel htmlFor="ng-custom-away">Away team</FieldLabel>
        <Select
          id="ng-custom-away"
          data-testid="new-game-custom-away-team-select"
          value={awayTeamId}
          onChange={(e: React.ChangeEvent<HTMLSelectElement>) => onAwayChange(e.target.value)}
        >
          {teams.map((t) => (
            <option key={t.id} value={t.id}>
              {customTeamToDisplayName(t)}
            </option>
          ))}
        </Select>
      </FieldGroup>
      <FieldGroup>
        <FieldLabel htmlFor="ng-custom-home">Home team</FieldLabel>
        <Select
          id="ng-custom-home"
          data-testid="new-game-custom-home-team-select"
          value={homeTeamId}
          onChange={(e: React.ChangeEvent<HTMLSelectElement>) => onHomeChange(e.target.value)}
        >
          {teams.map((t) => (
            <option key={t.id} value={t.id}>
              {customTeamToDisplayName(t)}
            </option>
          ))}
        </Select>
      </FieldGroup>
    </>
  );
};

export default CustomTeamMatchup;
