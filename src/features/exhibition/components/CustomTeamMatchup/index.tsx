import * as React from "react";

import { customTeamToDisplayName } from "@feat/customTeams/adapters/customTeamAdapter";
import TeamLogo from "@feat/teamLogos/components/TeamLogo";
import Icon from "@shared/components/Icon";
import { teamColorsOf } from "@shared/utils/teamColors";

import type { TeamWithRoster } from "@storage/types";

import { FieldLabel, Select } from "../../styles";
import { Club, Empty, Matchup, Swap } from "./styles";

type Props = {
  teams: TeamWithRoster[];
  awayTeamId: string;
  homeTeamId: string;
  onAwayChange: (id: string) => void;
  onHomeChange: (id: string) => void;
  onSwap: () => void;
};

const CustomTeamMatchup: React.FunctionComponent<Props> = ({
  teams,
  awayTeamId,
  homeTeamId,
  onAwayChange,
  onHomeChange,
  onSwap,
}) => {
  if (teams.length === 0) {
    return (
      <Empty>
        <Icon name="teams" size={34} />
        <div>
          <strong>No custom teams yet.</strong> Add two teams in Manage teams to play an exhibition.
        </div>
      </Empty>
    );
  }

  const club = (side: "away" | "home", id: string, change: (id: string) => void) => {
    const team = teams.find((t) => t.id === id);
    return (
      <Club $stripe={team && teamColorsOf(team).primary}>
        <FieldLabel htmlFor={`ng-custom-${side}`}>
          {side === "away" ? "Away team" : "Home team"}
        </FieldLabel>
        <TeamLogo team={team} size={64} />
        <Select
          id={`ng-custom-${side}`}
          data-testid={`new-game-custom-${side}-team-select`}
          value={id}
          onChange={(e) => change(e.target.value)}
        >
          {teams.map((t) => (
            <option key={t.id} value={t.id}>
              {customTeamToDisplayName(t)}
            </option>
          ))}
        </Select>
      </Club>
    );
  };

  return (
    <Matchup>
      {club("away", awayTeamId, onAwayChange)}
      <Swap
        type="button"
        aria-label="Swap home and away"
        title="Swap home and away"
        onClick={onSwap}
        disabled={awayTeamId === homeTeamId}
      >
        <Icon name="swap" size={23} />
      </Swap>
      {club("home", homeTeamId, onHomeChange)}
    </Matchup>
  );
};

export default CustomTeamMatchup;
