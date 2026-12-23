import * as React from "react";

import {
  deriveStandings,
  divisionsOf,
  isPlayoffGame,
  type PlayoffSeries,
  playoffSeriesOf,
} from "@blipit/league";
import { SrOnly } from "@feat/gameplay/components/LineScore/styles";
import type { SeasonGameRecord, SeasonRecord, SeasonTeamRecord } from "@feat/league/storage/types";
import AbandonSeasonButton from "@feat/leagues/components/AbandonSeasonButton";
import { StepLink } from "@feat/leagues/components/NextSeasonButton/styles";
import { formatRecord, ordinal } from "@feat/leagues/components/SeasonRecap/format";
import { useSeasonLogos } from "@feat/leagues/hooks/useSeasonLogos";
import { useStoredRecords } from "@feat/leagues/hooks/useStoredRecords";
import { roundNames } from "@feat/leagues/utils/playoffNames";
import { seasonFormatText } from "@feat/leagues/utils/seasonPresets";
import { seasonProgressOf } from "@feat/leagues/utils/seasonProgress";
import { seasonTeamNames } from "@feat/leagues/utils/seasonTeamNames";
import TeamLogo from "@feat/teamLogos/components/TeamLogo";
import Icon from "@shared/components/Icon";
import { teamColorsOf } from "@shared/utils/teamColors";

import {
  Actions,
  Band,
  BandText,
  Body,
  Card,
  ContinueLink,
  LeagueName,
  ListHeading,
  Matchup,
  MatchupList,
  Place,
  ProgressBar,
  ProgressRow,
  Rank,
  Record,
  RoundName,
  Row,
  Side,
  Table,
  TeamCell,
} from "./styles";

type Props = { season: SeasonRecord; onAbandoned: () => void };

const ROWS = 3;
const MATCHUPS = 4;

const stillPlayed = ({ winner }: PlayoffSeries): boolean => winner === null;

/** A league whose season is being played: where it stands, what is next, and the way in. */
const RunningLeagueCard: React.FunctionComponent<Props> = ({ season, onAbandoned }) => {
  const { id: seasonId, rulesetVersion, playoffFormat, userCustomTeamId, currentGameDay } = season;
  const headingId = React.useId();
  const query = React.useMemo(() => ({ selector: { seasonId } }), [seasonId]);
  const { records: teams, loading: loadingTeams } = useStoredRecords<SeasonTeamRecord>(
    "seasonTeams",
    query,
  );
  const { records: games, loading: loadingGames } = useStoredRecords<SeasonGameRecord>(
    "seasonGames",
    query,
  );
  const logos = useSeasonLogos(teams);

  const { standings, series, regularGames } = React.useMemo(
    () => ({
      standings: deriveStandings(
        games,
        teams.map(({ id }) => id),
        rulesetVersion,
      ),
      series: playoffSeriesOf(games, { playoffFormat }),
      regularGames: games.filter((game) => !isPlayoffGame(game)),
    }),
    [games, teams, rulesetVersion, playoffFormat],
  );

  // All at once, so that the card doesn't change its colors and height as it fills.
  if (loadingTeams || loadingGames) return null;

  const { day, totalDays, playoffs } = seasonProgressOf(season);
  const teamById = new Map(teams.map((team) => [team.id, team]));
  const namesOf = (id: string) => {
    const team = teamById.get(id);
    return team ? seasonTeamNames(team) : { full: "", short: "" };
  };
  const managedId = teams.find(
    ({ customTeamId }) => userCustomTeamId && customTeamId === userCustomTeamId,
  )?.id;
  const hasResults = regularGames.some(({ status }) => status === "completed");
  const featuredId = managedId ?? (hasResults ? standings[0]?.seasonTeamId : undefined);
  const featuredLogo = featuredId && logos.get(featuredId);
  const place = standings.findIndex(({ seasonTeamId }) => seasonTeamId === featuredId);
  // One table, or the best records of all divisions, where a place says nothing.
  const isOneTable = divisionsOf(season).length === 0;

  let standing: string | null = null;
  if (featuredId && !hasResults) standing = `You manage ${namesOf(featuredId).full}`;
  else if (featuredId && managedId) {
    const record = formatRecord(standings[place]);
    standing = `${namesOf(featuredId).full}: ${isOneTable ? `${ordinal(place + 1)}, ` : ""}${record}`;
  } else if (featuredId) {
    standing = `${namesOf(featuredId).full} ${isOneTable ? "lead" : "have the best record"} at ${formatRecord(standings[place])}`;
  }

  const openGames = regularGames.filter(({ status }) => status !== "completed");
  const isManagedGame = (game: SeasonGameRecord) =>
    game.homeSeasonTeamId === managedId || game.awaySeasonTeamId === managedId;
  const upcoming = managedId
    ? openGames
        .filter(isManagedGame)
        .sort((a, b) => a.gameDay - b.gameDay)
        .slice(0, 1)
    : openGames.filter(({ gameDay }) => gameDay === currentGameDay);
  const openSeries = series.filter(stillPlayed);

  // The managed team's own row too, when it isn't among the first ones.
  const rows = standings
    .map((row, i) => ({ row, rank: i + 1 }))
    .filter(({ row, rank }) => rank <= ROWS || row.seasonTeamId === managedId);

  const sideOf = (id: string, runs?: number) => (
    <Side>
      <TeamLogo team={logos.get(id)} size={24} />
      <span aria-hidden="true">{namesOf(id).short}</span>
      <SrOnly>{namesOf(id).full}</SrOnly>
      {runs !== undefined && <strong>{runs}</strong>}
    </Side>
  );

  return (
    <Card aria-labelledby={headingId} data-testid="hub-continue-card">
      <Band $colors={featuredLogo ? teamColorsOf(featuredLogo) : null}>
        <BandText>
          <LeagueName id={headingId}>{season.name}</LeagueName>
          <Place>{standing ?? seasonFormatText(season)}</Place>
        </BandText>
        {featuredLogo ? (
          <TeamLogo team={featuredLogo} size={64} />
        ) : (
          <Icon name="trophy" size={44} />
        )}
      </Band>

      <Body>
        <ProgressRow>
          <strong>{playoffs ?? `Day ${day} / ${totalDays}`}</strong>
          {standing && <span>{seasonFormatText(season)}</span>}
        </ProgressRow>
        <ProgressBar
          value={playoffs ? totalDays : day - 1}
          max={totalDays}
          aria-label={
            playoffs ? "Regular season played" : `Season progress: day ${day} of ${totalDays}`
          }
        />

        {openSeries.length > 0 && (
          <>
            <ListHeading>Playoffs</ListHeading>
            <MatchupList>
              {openSeries.slice(0, MATCHUPS).map(({ round, higherSeed, lowerSeed, wins }) => (
                <Matchup key={round}>
                  <RoundName>{roundNames(season, round).title}</RoundName>
                  {sideOf(higherSeed, wins[higherSeed])}
                  <span>–</span>
                  {sideOf(lowerSeed, wins[lowerSeed])}
                </Matchup>
              ))}
            </MatchupList>
          </>
        )}

        {!playoffs && upcoming.length > 0 && (
          <>
            <ListHeading>{managedId ? "Your next game" : "Up next"}</ListHeading>
            <MatchupList>
              {upcoming.slice(0, MATCHUPS).map(({ id, awaySeasonTeamId, homeSeasonTeamId }) => (
                <Matchup key={id}>
                  {sideOf(awaySeasonTeamId)}
                  <span>at</span>
                  {sideOf(homeSeasonTeamId)}
                </Matchup>
              ))}
            </MatchupList>
          </>
        )}

        {hasResults && (
          <>
            <ListHeading>{isOneTable ? "Standings" : "Best records"}</ListHeading>
            <Table>
              {rows.map(({ row, rank }) => (
                <Row key={row.seasonTeamId} $isManaged={row.seasonTeamId === managedId}>
                  <Rank>{rank}</Rank>
                  <TeamCell>
                    <TeamLogo team={logos.get(row.seasonTeamId)} size={24} />
                    <span>{namesOf(row.seasonTeamId).full}</span>
                  </TeamCell>
                  <Record>{formatRecord(row)}</Record>
                </Row>
              ))}
            </Table>
          </>
        )}

        <Actions>
          <ContinueLink
            to={`/leagues/${seasonId}`}
            aria-label={`Continue ${season.name}`}
            data-testid="hub-continue-link"
          >
            <Icon name="play" /> Continue
          </ContinueLink>
          <StepLink to={`/leagues/${seasonId}/schedule`} aria-label={`Schedule of ${season.name}`}>
            Schedule
          </StepLink>
          <AbandonSeasonButton season={season} onAbandoned={onAbandoned} />
        </Actions>
      </Body>
    </Card>
  );
};

export default RunningLeagueCard;
