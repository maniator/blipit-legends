import * as React from "react";

import { playoffGameOf, scheduledTimeOfDay } from "@blipit/league";
import { simulateGame } from "@feat/league/storage/leagueStore";
import type { SeasonGameRecord } from "@feat/league/storage/types";
import { GameActionBtn } from "@feat/leagues/components/styles";
import TeamName from "@feat/leagues/components/TeamName";
import { SeasonContextProvider, useSeasonContext } from "@feat/leagues/context/SeasonContext";
import { useReturnToSpot } from "@feat/leagues/hooks/useReturnToSpot";
import { useSeasonLogos } from "@feat/leagues/hooks/useSeasonLogos";
import { finalScoreOf } from "@feat/leagues/storage/gameBreakdown";
import { keptLeagueGame } from "@feat/leagues/storage/keptLeagueGame";
import {
  type GameBreakdownLocationState,
  gameBreakdownPath,
} from "@feat/leagues/utils/gameBreakdownPath";
import { mayReplayLeftGame } from "@feat/leagues/utils/leftGames";
import { playoffGameName, type SeasonLeagues } from "@feat/leagues/utils/playoffNames";
import { seasonProgressOf } from "@feat/leagues/utils/seasonProgress";
import { type SeasonTeamNames, seasonTeamNames } from "@feat/leagues/utils/seasonTeamNames";
import { simulationProblem } from "@feat/leagues/utils/simulationProblem";
import { problemText } from "@feat/space/problemText";
import TeamLogo from "@feat/teamLogos/components/TeamLogo";
import EmptyState from "@shared/components/EmptyState";
import Icon from "@shared/components/Icon";
import { BackBtn, PageContainer, PageHeader } from "@shared/components/PageLayout/styles";
import { leagueGamePath } from "@shared/utils/gamePath";
import { appLog } from "@shared/utils/logger";
import { TIME_OF_DAY_LABELS } from "@shared/utils/timeOfDay";
import { useNavigate, useParams } from "react-router";
import { useLiveRxQuery } from "rxdb/plugins/react";

import type { LeagueGameLocationState } from "@storage/types";

import {
  DayHeader,
  DaySection,
  FinishedGameRow,
  GameRow,
  GameRowActions,
  GameRowArrow,
  GameRowAway,
  GameRowHome,
  GameRowResult,
  GameRowStatus,
  GameRowTime,
  GoToDayLink,
  PageTitle,
  ScheduleList,
  SimulateError,
} from "./styles";

const UNKNOWN_AWAY: SeasonTeamNames = { full: "Away", short: "AWAY" };
const UNKNOWN_HOME: SeasonTeamNames = { full: "Home", short: "HOME" };

/** What the games of a day are, whose semifinals are at the same game. */
const headingOf = (season: SeasonLeagues, [game, ...others]: SeasonGameRecord[]): string => {
  const playoffGame = playoffGameOf(game);
  if (!playoffGame) return `Day ${game.gameDay + 1}`;
  if (others.length === 0) return playoffGameName(season, playoffGame);
  const { round, number } = playoffGame;
  return `${round.includes("semi") ? "Semifinals" : "League finals"}, game ${number}`;
};

const dayId = (gameDay: number) => `schedule-day-${gameDay}`;
const rowId = (gameId: string) => `schedule-game-${gameId}`;

// ---------------------------------------------------------------------------
// Inner component — requires SeasonContextProvider
// ---------------------------------------------------------------------------

const SeasonSchedulePageInner: React.FunctionComponent = () => {
  const navigate = useNavigate();
  const { seasonId } = useParams<{ seasonId: string }>();
  const { season, seasonTeams, loading } = useSeasonContext();

  const gamesQuery = React.useMemo(
    () => ({ selector: { seasonId: seasonId ?? "" }, sort: [{ gameDay: "asc" as const }] }),
    [seasonId],
  );

  const { results: gameResults, loading: gamesLoading } = useLiveRxQuery<SeasonGameRecord>({
    collection: "seasonGames",
    query: gamesQuery,
  });

  const games = React.useMemo(
    () => gameResults.map((d) => d.toJSON() as unknown as SeasonGameRecord),
    [gameResults],
  );

  const teamNamesById = React.useMemo(
    () => new Map(seasonTeams.map((team) => [team.id, seasonTeamNames(team)])),
    [seasonTeams],
  );

  const logos = useSeasonLogos(seasonTeams);

  // Which season team ID does the user manage (if any)?
  const userSeasonTeamId = React.useMemo(() => {
    if (!season?.userCustomTeamId) return null;
    return seasonTeams.find((t) => t.customTeamId === season.userCustomTeamId)?.id ?? null;
  }, [season, seasonTeams]);

  const openGame = (seasonGameId: string, choice: "manage" | "watch") => {
    const state: LeagueGameLocationState = { choice };
    navigate(leagueGamePath(seasonGameId), { state });
  };

  const [simulatingId, setSimulatingId] = React.useState<string | null>(null);
  const [simulateError, setSimulateError] = React.useState<{
    gameId: string;
    message: string;
  } | null>(null);
  const justSimulatedId = React.useRef<string | null>(null);

  const handleSimulate = async (gameId: string) => {
    if (simulatingId !== null || !season || !mayReplayLeftGame(gameId)) return;
    setSimulatingId(gameId);
    setSimulateError(null);
    try {
      const problem = simulationProblem(await simulateGame(season.id, gameId));
      if (problem) setSimulateError({ gameId, message: problem });
      else justSimulatedId.current = gameId;
    } catch (err: unknown) {
      appLog.error("[SeasonSchedulePage] simulate error:", err);
      const message = problemText(err, "Unable to simulate the game. Please try again.");
      setSimulateError({ gameId, message });
    } finally {
      setSimulatingId(null);
    }
  };

  // The pressed button gives way to the score, so keyboard and screen reader users go on there.
  React.useEffect(() => {
    const id = justSimulatedId.current;
    if (!id || !games.some((game) => game.id === id && finalScoreOf(game))) return;
    justSimulatedId.current = null;
    if (document.activeElement && document.activeElement !== document.body) return;
    document.getElementById(rowId(id))?.focus({ preventScroll: true });
  }, [games, simulatingId]);

  // Group games by gameDay
  const byDay = React.useMemo(() => {
    const map = new Map<number, SeasonGameRecord[]>();
    for (const g of games) {
      const arr = map.get(g.gameDay) ?? [];
      arr.push(g);
      map.set(g.gameDay, arr);
    }
    return [...map.entries()].sort(([a], [b]) => a - b);
  }, [games]);

  const { pageRef, rememberSpot } = useReturnToSpot(season ? games.length : 0);

  const handleOpenBoxScore = (event: React.MouseEvent, gameId: string) => {
    // The second tap of a double tap would open the page twice, and Back would seem stuck.
    if (event.detail > 1) event.preventDefault();
    const opensElsewhere = event.ctrlKey || event.metaKey || event.shiftKey;
    if (!opensElsewhere) rememberSpot(rowId(gameId));
  };

  if (loading || gamesLoading) {
    return (
      <PageContainer data-testid="season-schedule">
        <PageHeader>
          <BackBtn
            type="button"
            onClick={() => navigate(`/leagues/${seasonId}`)}
            aria-label="Back to season"
          >
            ← Season
          </BackBtn>
        </PageHeader>
        <PageTitle>Schedule</PageTitle>
        <EmptyState title="Loading…" body="Loading schedule data." />
      </PageContainer>
    );
  }

  if (!season) {
    return (
      <PageContainer data-testid="season-schedule">
        <PageHeader>
          <BackBtn type="button" onClick={() => navigate("/leagues")} aria-label="Back to leagues">
            ← Leagues
          </BackBtn>
        </PageHeader>
        <PageTitle>Schedule</PageTitle>
        <EmptyState title="Season not found" body="This season does not exist." />
      </PageContainer>
    );
  }

  const { playoffs } = seasonProgressOf(season);

  // Not left to the browser, because the link would add a page to go back through.
  const goToCurrentDay = (event: React.MouseEvent) => {
    event.preventDefault();
    const header = document.getElementById(dayId(season.currentGameDay));
    header?.scrollIntoView();
    header?.focus({ preventScroll: true });
  };

  return (
    <PageContainer ref={pageRef} data-testid="season-schedule">
      <PageHeader>
        <BackBtn
          type="button"
          onClick={() => navigate(`/leagues/${seasonId}`)}
          aria-label="Back to season"
        >
          ← {season.name}
        </BackBtn>
      </PageHeader>
      <PageTitle>Schedule</PageTitle>
      {season.status === "active" && season.currentGameDay > 0 && (
        <GoToDayLink href={`#${dayId(season.currentGameDay)}`} onClick={goToCurrentDay}>
          Go to {playoffs ? playoffs.toLowerCase() : `day ${season.currentGameDay + 1}`}
        </GoToDayLink>
      )}

      {byDay.length === 0 ? (
        <EmptyState title="No games scheduled" body="No games have been generated yet." />
      ) : (
        <ScheduleList>
          {byDay.map(([day, dayGames]) => (
            <DaySection key={day}>
              <DayHeader id={dayId(day)} tabIndex={-1}>
                {headingOf(season, dayGames)}
              </DayHeader>
              {dayGames.map((game) => {
                const away = teamNamesById.get(game.awaySeasonTeamId) ?? UNKNOWN_AWAY;
                const home = teamNamesById.get(game.homeSeasonTeamId) ?? UNKNOWN_HOME;
                const time = TIME_OF_DAY_LABELS[scheduledTimeOfDay(game.derivedSeed)];
                const finalScore = finalScoreOf(game);
                if (finalScore) {
                  const { awayScore, homeScore } = finalScore;
                  const state: GameBreakdownLocationState = { openedFrom: "Schedule" };
                  return (
                    <FinishedGameRow
                      key={game.id}
                      id={rowId(game.id)}
                      to={gameBreakdownPath(season.id, game.id)}
                      state={state}
                      onClick={(event) => handleOpenBoxScore(event, game.id)}
                      aria-label={`${away.full} ${awayScore}, ${home.full} ${homeScore}, ${time.toLowerCase()} game. Open the box score`}
                      data-testid={`game-row-${game.id}`}
                    >
                      <TeamLogo team={logos.get(game.awaySeasonTeamId)} size={24} />
                      <GameRowAway>
                        <TeamName names={away} />
                      </GameRowAway>
                      <span aria-hidden="true">@</span>
                      <TeamLogo team={logos.get(game.homeSeasonTeamId)} size={24} />
                      <GameRowHome>
                        <TeamName names={home} />
                      </GameRowHome>
                      <GameRowTime>{time}</GameRowTime>
                      <GameRowResult>
                        {awayScore}–{homeScore}
                      </GameRowResult>
                      <GameRowArrow aria-hidden="true">›</GameRowArrow>
                    </FinishedGameRow>
                  );
                }
                const isUserHome = userSeasonTeamId === game.homeSeasonTeamId;
                const isUserAway = userSeasonTeamId === game.awaySeasonTeamId;
                const isUserGame = isUserHome || isUserAway;
                const isPlayable =
                  season.status === "active" && game.gameDay === season.currentGameDay;
                const kept = isPlayable ? keptLeagueGame(game.id) : null;
                const isSimulating = simulatingId === game.id;
                return (
                  <GameRow key={game.id} data-testid={`game-row-${game.id}`}>
                    <TeamLogo team={logos.get(game.awaySeasonTeamId)} size={24} />
                    <GameRowAway>
                      <TeamName names={away} />
                    </GameRowAway>
                    <span aria-hidden="true">@</span>
                    <TeamLogo team={logos.get(game.homeSeasonTeamId)} size={24} />
                    <GameRowHome>
                      <TeamName names={home} />
                    </GameRowHome>
                    <GameRowTime>{time}</GameRowTime>
                    {isPlayable ? (
                      <>
                        <GameRowStatus $status={game.status}>
                          {game.status === "in_progress" && !isSimulating
                            ? "Live"
                            : kept
                              ? `${kept.score.join("–")}, inning ${kept.inning}`
                              : "—"}
                        </GameRowStatus>
                        <GameRowActions>
                          {isUserGame && (
                            <GameActionBtn
                              type="button"
                              $variant="primary"
                              onClick={() => openGame(game.id, "manage")}
                              disabled={simulatingId !== null}
                              data-testid={`play-game-${game.id}`}
                              aria-label={`${kept?.choice === "manage" ? "Continue" : "Play"} ${away.full} @ ${home.full} in Manager Mode`}
                            >
                              <Icon name="play" /> {kept?.choice === "manage" ? "Continue" : "Play"}
                            </GameActionBtn>
                          )}
                          <GameActionBtn
                            type="button"
                            $variant="secondary"
                            onClick={() => openGame(game.id, "watch")}
                            disabled={simulatingId !== null}
                            data-testid={`watch-game-${game.id}`}
                            aria-label={`${kept?.choice === "watch" ? "Continue watching" : "Watch"} ${away.full} @ ${home.full}`}
                          >
                            <Icon name="watch" /> {kept?.choice === "watch" ? "Continue" : "Watch"}
                          </GameActionBtn>
                          <GameActionBtn
                            type="button"
                            $variant="secondary"
                            onClick={() => void handleSimulate(game.id)}
                            disabled={simulatingId !== null}
                            aria-busy={isSimulating}
                            data-testid={`simulate-game-${game.id}`}
                            aria-label={`${isSimulating ? "Simulating" : "Simulate"} ${away.full} @ ${home.full}`}
                          >
                            {isSimulating ? (
                              "Simulating…"
                            ) : (
                              <>
                                <Icon name="skip" /> Simulate
                              </>
                            )}
                          </GameActionBtn>
                        </GameRowActions>
                        {simulateError?.gameId === game.id && (
                          <SimulateError>{simulateError.message}</SimulateError>
                        )}
                      </>
                    ) : (
                      <GameRowStatus $status={game.status}>—</GameRowStatus>
                    )}
                  </GameRow>
                );
              })}
            </DaySection>
          ))}
        </ScheduleList>
      )}
    </PageContainer>
  );
};

const SeasonSchedulePage: React.FunctionComponent = () => (
  <SeasonContextProvider>
    <SeasonSchedulePageInner />
  </SeasonContextProvider>
);

export default SeasonSchedulePage;
