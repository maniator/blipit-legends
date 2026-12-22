import * as React from "react";

import type { SeasonGameRecord } from "@feat/league/storage/types";
import { GameActionBtn } from "@feat/leagues/components/styles";
import { SeasonContextProvider, useSeasonContext } from "@feat/leagues/context/SeasonContext";
import { finalScoreOf } from "@feat/leagues/storage/gameBreakdown";
import {
  type GameBreakdownLocationState,
  gameBreakdownPath,
} from "@feat/leagues/utils/gameBreakdownPath";
import { type SeasonTeamNames, seasonTeamNames } from "@feat/leagues/utils/seasonTeamNames";
import EmptyState from "@shared/components/EmptyState";
import { BackBtn, PageContainer, PageHeader } from "@shared/components/PageLayout/styles";
import { leagueGamePath } from "@shared/utils/gamePath";
import { useNavigate, useParams } from "react-router";
import { useLiveRxQuery } from "rxdb/plugins/react";

import type { LeagueGameLocationState } from "@storage/types";

import {
  DayHeader,
  DaySection,
  FinishedGameRow,
  FullTeamName,
  GameRow,
  GameRowActions,
  GameRowArrow,
  GameRowAway,
  GameRowHome,
  GameRowResult,
  GameRowStatus,
  PageTitle,
  ScheduleList,
  ShortTeamName,
} from "./styles";
import { useKeepScheduleSpot } from "./useKeepScheduleSpot";

const UNKNOWN_AWAY: SeasonTeamNames = { full: "Away", short: "AWAY" };
const UNKNOWN_HOME: SeasonTeamNames = { full: "Home", short: "HOME" };

/** Shows the full name where there is room for it. */
const TeamName: React.FunctionComponent<{ names: SeasonTeamNames }> = ({ names }) => (
  <>
    <ShortTeamName>{names.short}</ShortTeamName>
    <FullTeamName>{names.full}</FullTeamName>
  </>
);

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

  // Which season team ID does the user manage (if any)?
  const userSeasonTeamId = React.useMemo(() => {
    if (!season?.userCustomTeamId) return null;
    return seasonTeams.find((t) => t.customTeamId === season.userCustomTeamId)?.id ?? null;
  }, [season, seasonTeams]);

  const openGame = (seasonGameId: string, choice: "manage" | "watch") => {
    const state: LeagueGameLocationState = { choice };
    navigate(leagueGamePath(seasonGameId), { state });
  };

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

  const { pageRef, rowId, rememberSpot } = useKeepScheduleSpot(
    loading || gamesLoading ? 0 : games.length,
  );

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

      {byDay.length === 0 ? (
        <EmptyState title="No games scheduled" body="No games have been generated yet." />
      ) : (
        <ScheduleList>
          {byDay.map(([day, dayGames]) => (
            <DaySection key={day}>
              <DayHeader>Day {day + 1}</DayHeader>
              {dayGames.map((game) => {
                const away = teamNamesById.get(game.awaySeasonTeamId) ?? UNKNOWN_AWAY;
                const home = teamNamesById.get(game.homeSeasonTeamId) ?? UNKNOWN_HOME;
                const finalScore = finalScoreOf(game);
                if (finalScore) {
                  const { awayScore, homeScore } = finalScore;
                  const state: GameBreakdownLocationState = { fromSchedule: true };
                  return (
                    <FinishedGameRow
                      key={game.id}
                      id={rowId(game.id)}
                      to={gameBreakdownPath(season.id, game.id)}
                      state={state}
                      onClick={() => rememberSpot(game.id)}
                      aria-label={`${away.full} ${awayScore}, ${home.full} ${homeScore}. Open the box score`}
                      data-testid={`game-row-${game.id}`}
                    >
                      <GameRowAway>
                        <TeamName names={away} />
                      </GameRowAway>
                      <span aria-hidden="true">@</span>
                      <GameRowHome>
                        <TeamName names={home} />
                      </GameRowHome>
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
                return (
                  <GameRow key={game.id} data-testid={`game-row-${game.id}`}>
                    <GameRowAway>
                      <TeamName names={away} />
                    </GameRowAway>
                    <span aria-hidden="true">@</span>
                    <GameRowHome>
                      <TeamName names={home} />
                    </GameRowHome>
                    {season.status === "active" && game.gameDay === season.currentGameDay ? (
                      <>
                        <GameRowStatus $status={game.status}>
                          {game.status === "in_progress" ? "Live" : "—"}
                        </GameRowStatus>
                        <GameRowActions>
                          {isUserGame && (
                            <GameActionBtn
                              type="button"
                              $variant="primary"
                              onClick={() => openGame(game.id, "manage")}
                              data-testid={`play-game-${game.id}`}
                              aria-label={`Play ${away.full} @ ${home.full} in Manager Mode`}
                            >
                              ▶ Play
                            </GameActionBtn>
                          )}
                          <GameActionBtn
                            type="button"
                            $variant="secondary"
                            onClick={() => openGame(game.id, "watch")}
                            data-testid={`watch-game-${game.id}`}
                            aria-label={`Watch ${away.full} @ ${home.full}`}
                          >
                            👁 Watch
                          </GameActionBtn>
                        </GameRowActions>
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
