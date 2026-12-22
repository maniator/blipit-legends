import * as React from "react";

import type { SeasonTeamRecord } from "@feat/league/storage/types";
import type { TeamStandingRow } from "@feat/league/utils/deriveStandings";
import { seasonTeamPath } from "@feat/leagues/utils/leaguePaths";
import { seasonTeamName } from "@feat/leagues/utils/seasonTeam";
import { useNavigate } from "react-router";

import {
  StandingsRow,
  StandingsTable,
  StandingsTd,
  StandingsTeamName,
  StandingsTh,
} from "./styles";

type Props = {
  seasonId: string;
  standings: TeamStandingRow[];
  seasonTeams: SeasonTeamRecord[];
};

/** Every team's record, best first. A row opens the team. */
const SeasonStandings: React.FunctionComponent<Props> = ({ seasonId, standings, seasonTeams }) => {
  const navigate = useNavigate();
  const nameById = new Map(seasonTeams.map((team) => [team.id, seasonTeamName(team)]));
  return (
    <StandingsTable aria-label="Standings">
      <thead>
        <tr>
          <StandingsTh scope="col">Team</StandingsTh>
          <StandingsTh scope="col" aria-label="Wins">
            W
          </StandingsTh>
          <StandingsTh scope="col" aria-label="Losses">
            L
          </StandingsTh>
          <StandingsTh scope="col" aria-label="Win percentage">
            PCT
          </StandingsTh>
          <StandingsTh scope="col" aria-label="Run differential">
            RD
          </StandingsTh>
        </tr>
      </thead>
      <tbody>
        {standings.map((row, i) => {
          const teamPath = seasonTeamPath(seasonId, row.seasonTeamId);
          return (
            <StandingsRow
              key={row.seasonTeamId}
              $rank={i}
              onClick={() => navigate(teamPath)}
              onKeyDown={(e: React.KeyboardEvent) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  navigate(teamPath);
                }
              }}
              tabIndex={0}
              title="View team"
            >
              <StandingsTd>
                <StandingsTeamName>{nameById.get(row.seasonTeamId) ?? "—"}</StandingsTeamName>
              </StandingsTd>
              <StandingsTd>{row.wins}</StandingsTd>
              <StandingsTd>{row.losses}</StandingsTd>
              <StandingsTd>{row.winPct.toFixed(3).replace(/^0/, "")}</StandingsTd>
              <StandingsTd>
                {row.runDifferential >= 0 ? "+" : ""}
                {row.runDifferential}
              </StandingsTd>
            </StandingsRow>
          );
        })}
      </tbody>
    </StandingsTable>
  );
};

export default SeasonStandings;
