import * as React from "react";

import type { TieBreak } from "@blipit/league";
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
  TieNote,
  YourTeam,
} from "./styles";

type Props = {
  seasonId: string;
  standings: TeamStandingRow[];
  seasonTeams: SeasonTeamRecord[];
  /** The player's own team, if they manage one. */
  userSeasonTeamId?: string | null;
  /** Whether the top two play a final. A tie for second place then decides who gets there. */
  hasFinal: boolean;
};

const WON_BY: Record<TieBreak, string> = {
  "head-to-head": "on the games between the level teams",
  "run-differential": "on run differential",
  "coin-flip": "on a coin flip",
};

/** Every team's record, best first. A row opens the team. */
const SeasonStandings: React.FunctionComponent<Props> = ({
  seasonId,
  standings,
  seasonTeams,
  userSeasonTeamId = null,
  hasFinal,
}) => {
  const navigate = useNavigate();
  const nameById = new Map(seasonTeams.map((team) => [team.id, seasonTeamName(team)]));
  // Only seasons that count the games between tied teams say what settled a tie.
  const isTieShown = standings.some(({ wonTieBy, winPct }) => wonTieBy !== undefined && winPct > 0);
  const second = hasFinal ? standings.at(1) : undefined;
  return (
    <>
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
                  {row.seasonTeamId === userSeasonTeamId && <YourTeam> Your team</YourTeam>}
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
      {isTieShown && (
        <TieNote>
          {second?.wonTieBy &&
            `${nameById.get(second.seasonTeamId)} reached the final ${WON_BY[second.wonTieBy]}. `}
          Teams level on PCT are ordered by their games against each other, then by run differential
          (RD), then by a coin flip. Three or more level teams are compared as a group.
        </TieNote>
      )}
    </>
  );
};

export default SeasonStandings;
