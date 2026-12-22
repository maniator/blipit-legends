/** The playoffs on the season page: a final between two teams, or a bracket of four. */
import * as React from "react";

import { hasSemifinals, type PlayoffSeries } from "@blipit/league";
import type { SeasonRecord, SeasonTeamRecord } from "@feat/league/storage/types";
import { finalScoreOf } from "@feat/leagues/storage/gameBreakdown";
import { isSemifinal, playoffsWord } from "@feat/leagues/utils/playoffNames";
import { type SeasonTeamNames, seasonTeamNames } from "@feat/leagues/utils/seasonTeamNames";

import Bracket from "./Bracket";
import { focusIfLost } from "./focusIfLost";
import SeriesCard from "./SeriesCard";
import SimulateRest from "./SimulateRest";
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
  return `Your ${name} are in the final. It starts once the other semifinal is over: watch or simulate its games.`;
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

  // The games of a day have to be over before those of the next one. The stored day says the same,
  // but it moves on a moment after the last result.
  const nextDayOf = (one: PlayoffSeries): number =>
    one.games.find((game) => finalScoreOf(game) === null)?.gameDay ?? Infinity;
  const today = Math.min(...series.map(nextDayOf));

  // The player's own series comes first, and then what can be played now.
  const rankOf = (one: PlayoffSeries): number => {
    if (!isSemifinal(one.round)) return 0;
    if (one.winner !== null) return 4;
    if (playersTeam && isIn(one, playersTeam.id)) return 1;
    return nextDayOf(one) === today ? 2 : 3;
  };
  const inOrder = [...series].sort((a, b) => rankOf(a) - rankOf(b));

  const last = playersTeam && series.findLast((one) => isIn(one, playersTeam.id));
  const mayStillPlay = last !== undefined && last.loser !== playersTeam?.id;
  const [isBusy, setIsBusy] = React.useState(false);

  const titleRef = React.useRef<HTMLHeadingElement>(null);
  React.useEffect(() => {
    if (takesFocus) focusIfLost(titleRef.current);
  }, [takesFocus]);

  return (
    <>
      {isFourTeams && (
        <Card aria-labelledby="playoffs-title" data-testid="playoffs-card">
          <CardTitle id="playoffs-title" ref={titleRef} tabIndex={-1}>
            The playoffs
          </CardTitle>
          {news && <Standing role="status">{news}</Standing>}
          <Bracket series={series} namesOf={namesOf} isPlayers={isPlayers} />
        </Card>
      )}
      {season.status === "active" && !mayStillPlay && (
        <SimulateRest seasonId={season.id} onBusy={setIsBusy} />
      )}
      {inOrder.map((one, i) => (
        <SeriesCard
          key={one.round}
          season={season}
          namesOf={namesOf}
          isPlayers={isPlayers}
          winningTeam={(one.winner && teamById.get(one.winner)) || null}
          series={one}
          isWaiting={nextDayOf(one) > today}
          isBusy={isBusy}
          openedFrom={openedFrom}
          news={isFourTeams ? null : news}
          takesFocus={i === 0 && ((takesFocus && !isFourTeams) || !firstRounds.includes(one.round))}
        />
      ))}
    </>
  );
};

export default Playoffs;
