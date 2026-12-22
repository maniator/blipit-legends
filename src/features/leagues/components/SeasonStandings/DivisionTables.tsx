import * as React from "react";

import type { TeamStandingRow } from "@blipit/league";
import { seasonTeamPath } from "@feat/leagues/utils/leaguePaths";
import TeamLogo from "@feat/teamLogos/components/TeamLogo";
import type { TeamWithLogo } from "@feat/teamLogos/logoTeam";
import { useNavigate } from "react-router";

import {
  DivisionTitle,
  InPlayoffs,
  LeagueTitle,
  PlayoffSeed,
  StandingsRow,
  StandingsTable,
  StandingsTd,
  StandingsTeam,
  StandingsTeamName,
  StandingsTh,
  YourTeam,
} from "./styles";

interface Table {
  id: string;
  /** Left out for a season that has one table. */
  league?: string;
  title?: string;
  rows: TeamStandingRow[];
}

interface TableProps {
  table: Table;
  seasonId: string;
  nameById: ReadonlyMap<string, string>;
  logos: ReadonlyMap<string, TeamWithLogo>;
  managedTeamId?: string;
  /** How many teams of a table reach the playoffs. */
  playoffTeams?: number;
  /** The teams in a playoff place and their seeds, for tables that don't show it by their order. */
  seeds?: ReadonlyMap<string, number>;
}

const TeamTable: React.FunctionComponent<TableProps> = ({
  table,
  seasonId,
  nameById,
  logos,
  managedTeamId,
  playoffTeams,
  seeds,
}) => {
  const navigate = useNavigate();
  const { league, title, rows } = table;

  return (
    <StandingsTable aria-label={title ? `${league}, ${title} standings` : "Standings"}>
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
        {rows.map((row, i) => {
          const teamPath = seasonTeamPath(seasonId, row.seasonTeamId);
          return (
            <StandingsRow
              key={row.seasonTeamId}
              $rank={i}
              $isLastIn={i + 1 === playoffTeams}
              $isIn={seeds?.has(row.seasonTeamId) ?? false}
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
                <StandingsTeam>
                  <TeamLogo team={logos.get(row.seasonTeamId)} size={24} />
                  <span>
                    <StandingsTeamName>{nameById.get(row.seasonTeamId) ?? "—"}</StandingsTeamName>
                    {seeds?.has(row.seasonTeamId) && (
                      <PlayoffSeed>
                        <InPlayoffs>, in a playoff place, seed </InPlayoffs>
                        {seeds.get(row.seasonTeamId)}
                      </PlayoffSeed>
                    )}
                    {row.seasonTeamId === managedTeamId && <YourTeam> Your team</YourTeam>}
                  </span>
                </StandingsTeam>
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

interface Props extends Omit<TableProps, "table"> {
  tables: Table[];
}

/** One table for the season, or one for each division under the name of its league. */
const DivisionTables: React.FunctionComponent<Props> = ({ tables, ...rest }) => {
  const leagues = [...new Set(tables.map(({ league }) => league))];

  return leagues.map((league) => (
    <section key={league ?? "all"}>
      {league && <LeagueTitle>{league}</LeagueTitle>}
      {tables
        .filter((table) => table.league === league)
        .map((table) => (
          <React.Fragment key={table.id}>
            {table.title && <DivisionTitle>{table.title}</DivisionTitle>}
            <TeamTable table={table} {...rest} />
          </React.Fragment>
        ))}
    </section>
  ));
};

export default DivisionTables;
