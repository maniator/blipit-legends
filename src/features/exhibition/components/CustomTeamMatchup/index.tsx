import * as React from "react";

import { customTeamToDisplayName } from "@feat/customTeams/adapters/customTeamAdapter";
import TeamLogo from "@feat/teamLogos/components/TeamLogo";
import { theme } from "@shared/theme";

import type { TeamWithRoster } from "@storage/types";

import { FieldGroup, FieldLabel, SectionLabel, Select, TeamPicker } from "../../styles";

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
  if (teams.length === 0) {
    return (
      <FieldGroup>
        <SectionLabel>Custom Teams</SectionLabel>
        <p style={{ color: theme.colors.textHint, fontSize: "13px", margin: "4px 0 8px" }}>
          No custom teams yet.{" "}
          {onManageTeams && (
            <button
              type="button"
              onClick={onManageTeams}
              style={{
                background: "none",
                border: "none",
                color: theme.colors.textLink,
                cursor: "pointer",
                fontSize: "13px",
                padding: 0,
                textDecoration: "underline",
                fontFamily: "inherit",
              }}
            >
              Go to Manage Teams
            </button>
          )}{" "}
          to create one.
        </p>
      </FieldGroup>
    );
  }

  const teamOf = (id: string) => teams.find((team) => team.id === id);

  return (
    <>
      <FieldGroup>
        <FieldLabel htmlFor="ng-custom-away">Away team</FieldLabel>
        <TeamPicker>
          <TeamLogo team={teamOf(awayTeamId)} size={40} />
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
        </TeamPicker>
      </FieldGroup>
      <FieldGroup>
        <FieldLabel htmlFor="ng-custom-home">Home team</FieldLabel>
        <TeamPicker>
          <TeamLogo team={teamOf(homeTeamId)} size={40} />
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
        </TeamPicker>
      </FieldGroup>
    </>
  );
};

export default CustomTeamMatchup;
