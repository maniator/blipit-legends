/** The playoffs on the season page: a final between two teams, or a bracket. */
import * as React from "react";

import { hasSemifinals, type PlayoffSeries, TWO_LEAGUE_FORMAT } from "@blipit/league";
import type { SeasonRecord, SeasonTeamRecord } from "@feat/league/storage/types";
import { finalScoreOf } from "@feat/leagues/storage/gameBreakdown";
import {
  isTheFinal,
  playoffsWord,
  ROUND_NAMES,
  roundInText,
} from "@feat/leagues/utils/playoffNames";
import { type SeasonTeamNames, seasonTeamNames } from "@feat/leagues/utils/seasonTeamNames";

import Bracket from "./Bracket";
import { focusIfLost } from "./focusIfLost";
import SeriesCard from "./SeriesCard";
import SimulateRest from "./SimulateRest";
import { Card, CardTitle, EarlierRounds, Standing } from "./styles";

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
  if (isTheFinal(last.round) || last.winner === null) return null;
  if (last.loser === teamId)
    return `Your ${name} lost ${roundInText(last.round, "their")}. ${theRest}`;
  return `Your ${name} are in ${ROUND_NAMES[last.round].next}. It starts once the other series are over: watch or simulate their games.`;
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
  const hasBracket = hasSemifinals(season);
  const hasLeagues = season.playoffFormat === TWO_LEAGUE_FORMAT;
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
    if (isTheFinal(one.round)) return 0;
    if (one.winner !== null) return 4;
    if (playersTeam && isIn(one, playersTeam.id)) return 1;
    return nextDayOf(one) === today ? 2 : 3;
  };
  const inOrder = [...series].sort((a, b) => rankOf(a) - rankOf(b));

  const last = playersTeam && series.findLast((one) => isIn(one, playersTeam.id));
  const mayStillPlay = last !== undefined && last.loser !== playersTeam?.id;
  const othersToday = series.filter(
    (one) => nextDayOf(one) === today && !(playersTeam && isIn(one, playersTeam.id)),
  );
  const [isBusy, setIsBusy] = React.useState(false);

  const titleRef = React.useRef<HTMLHeadingElement>(null);
  React.useEffect(() => {
    if (takesFocus) focusIfLost(titleRef.current);
  }, [takesFocus]);

  // Seven series make a long page, so those of the rounds before are folded away.
  const isEarlier = ({ round }: PlayoffSeries): boolean =>
    hasLeagues &&
    series.some((one) => isTheFinal(one.round) || !one.round.includes("semi")) &&
    (round.includes("semi") || (!isTheFinal(round) && series.at(-1)?.round === "final"));
  const current = inOrder.filter((one) => !isEarlier(one));
  const earlier = series.filter(isEarlier);

  const cardOf = (one: PlayoffSeries) => (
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
      news={hasBracket ? null : news}
      takesFocus={
        one === current[0] && ((takesFocus && !hasBracket) || !firstRounds.includes(one.round))
      }
    />
  );

  return (
    <>
      {hasBracket && (
        <Card aria-labelledby="playoffs-title" data-testid="playoffs-card">
          <CardTitle id="playoffs-title" ref={titleRef} tabIndex={-1}>
            The playoffs
          </CardTitle>
          {news && <Standing role="status">{news}</Standing>}
          <Bracket
            series={series}
            hasLeagues={hasLeagues}
            namesOf={namesOf}
            isPlayers={isPlayers}
          />
        </Card>
      )}
      {season.status === "active" && !mayStillPlay && (
        <SimulateRest seasonId={season.id} onBusy={setIsBusy} />
      )}
      {season.status === "active" && mayStillPlay && othersToday.length > 1 && (
        <SimulateRest seasonId={season.id} playersTeamId={playersTeam?.id} onBusy={setIsBusy} />
      )}
      {current.map(cardOf)}
      {earlier.length > 0 && (
        <EarlierRounds>
          <summary>Series that are over ({earlier.length})</summary>
          {earlier.map(cardOf)}
        </EarlierRounds>
      )}
    </>
  );
};

export default Playoffs;
