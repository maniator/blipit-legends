import * as React from "react";

import {
  deriveDivisionStandings,
  deriveStandings,
  hasPlayoffs,
  hasSemifinals,
  playoffPlaces,
  type TieBreak,
} from "@blipit/league";
import type { SeasonGameRecord, SeasonRecord, SeasonTeamRecord } from "@feat/league/storage/types";
import { useSeasonLogos } from "@feat/leagues/hooks/useSeasonLogos";
import { playoffsWord } from "@feat/leagues/utils/playoffNames";
import { seasonTeamName } from "@feat/leagues/utils/seasonTeam";

import DivisionTables from "./DivisionTables";
import { PlayoffNote, TieNote } from "./styles";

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
  const { standings, tables, seeds } = React.useMemo(() => {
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
    const hasDivisions = divisions.length > 0;
    return {
      standings: rows,
      // One table shows it with a line. Of several, a league's teams come from two.
      seeds:
        hasDivisions && hasPlayoffs(season) && games.length > 0
          ? new Map(
              playoffPlaces(season, games, seasonTeams).flatMap((ids) =>
                ids.slice(0, 4).map((id, i) => [id, i + 1] as const),
              ),
            )
          : undefined,
      tables: hasDivisions ? divisions : [{ id: "all", rows }],
    };
  }, [season, seasonTeams, games]);
  const nameById = new Map(seasonTeams.map((team) => [team.id, seasonTeamName(team)]));
  const logos = useSeasonLogos(seasonTeams);
  const managedTeam = seasonTeams.find(
    ({ customTeamId }) => customTeamId === season.userCustomTeamId,
  );
  const playoffTeams = hasSemifinals(season) ? 4 : 2;
  const isOneTable = tables.length === 1;
  const lastIn = hasPlayoffsBegun && isOneTable ? standings.at(playoffTeams - 1) : undefined;
  // Only seasons that count the games between tied teams say what settled a tie.
  const isTieShown = tables.some(({ rows }) =>
    rows.some(({ wonTieBy, winPct }) => wonTieBy !== undefined && winPct > 0),
  );

  const isAhead = season.status === "active" && !hasPlayoffsBegun;
  const goOn = "the winner of each division and the next two teams of each league";
  let note: string | null = null;
  if (seeds) {
    const what = isAhead ? "are in a playoff place" : "reached the playoffs";
    note = `Marked teams ${what}, with their seed: ${goOn}.`;
  } else if (hasPlayoffs(season) && isAhead) {
    if (!isOneTable) note = `T${goOn.slice(1)} reach the playoffs.`;
    else if (playoffTeams === 4) note = "The top four reach the playoffs.";
    else note = "The top two play the final for the title.";
  }

  return (
    <>
      <DivisionTables
        tables={tables}
        seasonId={season.id}
        nameById={nameById}
        logos={logos}
        managedTeamId={managedTeam?.id}
        playoffTeams={hasPlayoffs(season) && isOneTable ? playoffTeams : undefined}
        seeds={seeds}
      />
      {note && <PlayoffNote>{note}</PlayoffNote>}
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
