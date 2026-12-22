/** The playoffs on the season page: a final between two teams, or a bracket of four. */
import * as React from "react";

import { hasSemifinals, type PlayoffSeries } from "@blipit/league";
import type { SeasonRecord, SeasonTeamRecord } from "@feat/league/storage/types";
import { isSemifinal, playoffsWord } from "@feat/leagues/utils/playoffNames";
import { type SeasonTeamNames, seasonTeamNames } from "@feat/leagues/utils/seasonTeamNames";

import Bracket from "./Bracket";
import SeriesCard from "./SeriesCard";
import { Card, CardTitle, Standing } from "./styles";

type Props = {
  season: SeasonRecord;
  seasonTeams: SeasonTeamRecord[];
  /** Not empty. */
  series: PlayoffSeries[];
  /** Whether they take the place of the button that the player just pressed. */
  takesFocus?: boolean;
  /** What the Back button of a box score says. Left out, it leads to this season's page. */
  openedFrom?: string;
};

const UNKNOWN: SeasonTeamNames = { full: "Unknown team", short: "?" };

const isIn = ({ higherSeed, lowerSeed }: PlayoffSeries, teamId: string): boolean =>
  [higherSeed, lowerSeed].includes(teamId);

/** What the player should know when their team has no game to play, or null. */
const newsOf = (
  series: PlayoffSeries[],
  { teamId, name, playoffsName }: { teamId: string; name: string; playoffsName: string },
): string | null => {
  const last = series.findLast((one) => isIn(one, teamId));
  const theRest = "Watch or simulate the games that are left to finish the season.";
  if (!last) return `Your ${name} missed the ${playoffsName}. ${theRest}`;
  if (!isSemifinal(last.round) || last.winner === null) return null;
  if (last.loser === teamId) return `Your ${name} lost their semifinal. ${theRest}`;
  return `Your ${name} are in the final. It starts once the other semifinal is over.`;
};

const Playoffs: React.FunctionComponent<Props> = ({
  season,
  seasonTeams,
  series,
  takesFocus = false,
  openedFrom,
}) => {
  const teamById = new Map(seasonTeams.map((team) => [team.id, team]));
  const namesOf = (id: string) => {
    const team = teamById.get(id);
    return team ? seasonTeamNames(team) : UNKNOWN;
  };
  const playersTeam = seasonTeams.find(
    ({ customTeamId }) => customTeamId === season.userCustomTeamId,
  );
  const isPlayers = (id: string) => id === playersTeam?.id;
  const isFourTeams = hasSemifinals(season);
  const news =
    season.status === "active" && playersTeam
      ? newsOf(series, {
          teamId: playersTeam.id,
          name: namesOf(playersTeam.id).full,
          playoffsName: playoffsWord(season),
        })
      : null;

  // A series that begins while the player is here may take the place of what they just pressed.
  const [firstRounds] = React.useState(() => series.map(({ round }) => round));

  // What can be played comes first, the player's own series before the other.
  const rankOf = (one: PlayoffSeries): number => {
    if (!isSemifinal(one.round)) return 0;
    if (one.winner !== null) return 3;
    return playersTeam && isIn(one, playersTeam.id) ? 1 : 2;
  };
  const inOrder = [...series].sort((a, b) => rankOf(a) - rankOf(b));

  return (
    <>
      {isFourTeams && (
        <Card aria-labelledby="playoffs-title" data-testid="playoffs-card">
          <CardTitle id="playoffs-title">The playoffs</CardTitle>
          {news && <Standing>{news}</Standing>}
          <Bracket series={series} namesOf={namesOf} isPlayers={isPlayers} />
        </Card>
      )}
      {inOrder.map((one, i) => (
        <SeriesCard
          key={one.round}
          season={season}
          namesOf={namesOf}
          isPlayers={isPlayers}
          winningTeam={(one.winner && teamById.get(one.winner)) || null}
          series={one}
          openedFrom={openedFrom}
          news={isFourTeams ? null : news}
          takesFocus={i === 0 && (takesFocus || !firstRounds.includes(one.round))}
        />
      ))}
    </>
  );
};

export default Playoffs;
