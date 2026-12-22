/** The playoffs on the season page: a final between two teams, or a bracket. */
import * as React from "react";

import { hasSemifinals, type PlayoffSeries, TWO_LEAGUE_FORMAT } from "@blipit/league";
import type { SeasonRecord, SeasonTeamRecord } from "@feat/league/storage/types";
import { useSeasonLogos } from "@feat/leagues/hooks/useSeasonLogos";
import { finalScoreOf } from "@feat/leagues/storage/gameBreakdown";
import {
  isTheFinal,
  playoffsWord,
  roundInText,
  roundNames,
  seriesInText,
} from "@feat/leagues/utils/playoffNames";
import { type SeasonTeamNames, seasonTeamNames } from "@feat/leagues/utils/seasonTeamNames";

import Bracket from "./Bracket";
import { focusIfLost } from "./focusIfLost";
import SeriesCard from "./SeriesCard";
import SimulateRest, { type SimulateChoice } from "./SimulateRest";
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
  season: SeasonRecord,
  series: PlayoffSeries[],
  { teamId, name, playoffsName }: { teamId: string; name: string; playoffsName: string },
): string | null => {
  const last = series.findLast((one) => isIn(one, teamId));
  const theRest = "Watch or simulate the games that are left to finish the season.";
  if (!last) return `Your ${name} missed the ${playoffsName}. ${theRest}`;
  if (isTheFinal(last.round) || last.winner === null) return null;
  if (last.loser === teamId)
    return `Your ${name} lost ${roundInText(season, last.round, "their")}. ${theRest}`;
  const open = series.filter(({ winner }) => winner === null);
  const [others, whose] =
    open.length === 1
      ? [`${seriesInText(season, open[0].round)} is over`, "its"]
      : ["the other series are over", "their"];
  return `Your ${name} are in ${roundNames(season, last.round).next}. It starts once ${others}: watch or simulate ${whose} games.`;
};

/** Says that a round is over, until the next one has a result. Its series are folded away by then. */
const stageNewsOf = (series: PlayoffSeries[]): string | null => {
  const last = series.at(-1);
  if (!last || last.round.includes("semi")) return null;
  const stage = series.filter(
    ({ round }) => !round.includes("semi") && isTheFinal(round) === isTheFinal(last.round),
  );
  if (stage.some(({ games }) => games.some((game) => finalScoreOf(game) !== null))) return null;
  return isTheFinal(last.round)
    ? "Both leagues have a champion, and the final is set."
    : "The semifinals are over, and the final of each league is set.";
};

const Playoffs: React.FunctionComponent<Props> = ({
  season,
  seasonTeams,
  series,
  takesFocus = false,
  openedFrom,
}) => {
  const logos = useSeasonLogos(seasonTeams);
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
      ? newsOf(season, series, {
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
  const choices: SimulateChoice[] = [];
  if (season.status === "active") {
    if (othersToday.length > 1) choices.push(mayStillPlay ? "others" : "day");
    if (!mayStillPlay) choices.push("all");
  }

  // The series that the player's team is in stands above everything else.
  const own = hasBracket && last?.winner === null ? last : undefined;
  const stageNews = hasLeagues && season.status === "active" ? stageNewsOf(series) : null;

  const titleRef = React.useRef<HTMLHeadingElement>(null);
  React.useEffect(() => {
    if (takesFocus && !own) focusIfLost(titleRef.current);
  }, [takesFocus, own]);

  // What the player pressed can be gone when it is done.
  const hasOwn = own !== undefined;
  const hasOthers = choices.includes("others") || isBusy;
  const before = React.useRef({ hasOwn, hasOthers });
  React.useEffect(() => {
    const isGone = (before.current.hasOwn && !hasOwn) || (before.current.hasOthers && !hasOthers);
    before.current = { hasOwn, hasOthers };
    if (isGone && season.status === "active") focusIfLost(titleRef.current);
  }, [hasOwn, hasOthers, season.status]);

  // Seven series make a long page, so those of the rounds before are folded away.
  const isEarlier = ({ round }: PlayoffSeries): boolean =>
    hasLeagues &&
    series.some((one) => isTheFinal(one.round) || !one.round.includes("semi")) &&
    (round.includes("semi") || (!isTheFinal(round) && series.at(-1)?.round === "final"));
  const current = inOrder.filter((one) => !isEarlier(one));
  const [first] = current;
  const earlier = series.filter(isEarlier);

  const cardOf = (one: PlayoffSeries) => (
    <SeriesCard
      key={one.round}
      season={season}
      namesOf={namesOf}
      logos={logos}
      isPlayers={isPlayers}
      winningTeam={(one.winner && teamById.get(one.winner)) || null}
      series={one}
      isWaiting={nextDayOf(one) > today}
      isBusy={isBusy}
      openedFrom={openedFrom}
      news={hasBracket ? null : news}
      takesFocus={
        one === first &&
        ((takesFocus && (!hasBracket || hasOwn)) || !firstRounds.includes(one.round))
      }
    />
  );

  return (
    <>
      {own && cardOf(own)}
      {hasBracket && (
        <Card aria-labelledby="playoffs-title" data-testid="playoffs-card">
          <CardTitle id="playoffs-title" ref={titleRef} tabIndex={-1}>
            The playoffs
          </CardTitle>
          {(stageNews || news) && (
            <Standing role="status">{[stageNews, news].filter(Boolean).join(" ")}</Standing>
          )}
          <Bracket
            season={season}
            series={series}
            hasLeagues={hasLeagues}
            namesOf={namesOf}
            logos={logos}
            isPlayers={isPlayers}
          />
        </Card>
      )}
      <SimulateRest
        seasonId={season.id}
        playersTeamId={playersTeam?.id}
        choices={choices}
        onBusy={setIsBusy}
      />
      {current.filter((one) => one !== own).map(cardOf)}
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
