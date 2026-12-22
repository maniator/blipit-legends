import * as React from "react";

import {
  deriveDivisionStandings,
  deriveStandings,
  hasSemifinals,
  type TieBreak,
} from "@blipit/league";
import type { SeasonGameRecord, SeasonRecord, SeasonTeamRecord } from "@feat/league/storage/types";
import { playoffsWord } from "@feat/leagues/utils/playoffNames";
import { seasonTeamName } from "@feat/leagues/utils/seasonTeam";

import DivisionTables from "./DivisionTables";
import { TieNote } from "./styles";

type Props = {
  season: SeasonRecord;
  seasonTeams: SeasonTeamRecord[];
  /** The finished games of the season. */
  games: SeasonGameRecord[];
  /** A tie for the last place in the playoffs then says who got there. */
  hasPlayoffsBegun: boolean;
};

const WON_BY: Record<TieBreak, string> = {
  "head-to-head": "on the games between the level teams",
  "run-differential": "on run differential",
  "coin-flip": "on a coin flip",
};

/** Every team's record, best first, by division if there are any. A row opens the team. */
const SeasonStandings: React.FunctionComponent<Props> = ({
  season,
  seasonTeams,
  games,
  hasPlayoffsBegun,
}) => {
  const { standings, tables } = React.useMemo(() => {
    const rows = deriveStandings(
      games,
      seasonTeams.map(({ id }) => id),
      season.rulesetVersion,
    );
    const divisions = deriveDivisionStandings(season, seasonTeams, games).map(
      ({ division, leagueName, rows: ofDivision }) => ({
        id: division.id,
        league: leagueName,
        title: division.name,
        rows: ofDivision,
      }),
    );
    return {
      standings: rows,
      tables: divisions.length > 0 ? divisions : [{ id: "all", rows }],
    };
  }, [season, seasonTeams, games]);
  const nameById = new Map(seasonTeams.map((team) => [team.id, seasonTeamName(team)]));
  const managedTeam = seasonTeams.find(
    ({ customTeamId }) => customTeamId === season.userCustomTeamId,
  );
  const lastIn = hasPlayoffsBegun ? standings.at(hasSemifinals(season) ? 3 : 1) : undefined;
  // Only seasons that count the games between tied teams say what settled a tie.
  const isTieShown = tables.some(({ rows }) =>
    rows.some(({ wonTieBy, winPct }) => wonTieBy !== undefined && winPct > 0),
  );

  return (
    <>
      <DivisionTables
        tables={tables}
        seasonId={season.id}
        nameById={nameById}
        managedTeamId={managedTeam?.id}
      />
      {isTieShown && (
        <TieNote>
          {lastIn?.wonTieBy &&
            `${nameById.get(lastIn.seasonTeamId)} reached the ${playoffsWord(season)} ${WON_BY[lastIn.wonTieBy]}. `}
          Teams level on PCT are ordered by their games against each other, then by run differential
          (RD), then by a coin flip. Three or more level teams are compared as a group.
        </TieNote>
      )}
    </>
  );
};

export default SeasonStandings;
