import * as React from "react";

import { divisionsOf, hasPlayoffs } from "@blipit/league";
import { advanceSeason, simulateGame, simulateNextDay } from "@feat/league/storage/leagueStore";
import type { SeasonGameRecord } from "@feat/league/storage/types";
import AbandonedSeason from "@feat/leagues/components/AbandonedSeason";
import LeagueChampions from "@feat/leagues/components/LeagueChampions";
import NextSeasonButton from "@feat/leagues/components/NextSeasonButton";
import { NextSteps, StepLink } from "@feat/leagues/components/NextSeasonButton/styles";
import Playoffs from "@feat/leagues/components/Playoffs";
import SeasonRecap from "@feat/leagues/components/SeasonRecap";
import SeasonStandings from "@feat/leagues/components/SeasonStandings";
import { GameActionBtn } from "@feat/leagues/components/styles";
import { SeasonContextProvider, useSeasonContext } from "@feat/leagues/context/SeasonContext";
import { usePlayoffs } from "@feat/leagues/hooks/usePlayoffs";
import { useSeasonLogos } from "@feat/leagues/hooks/useSeasonLogos";
import { keptLeagueGame } from "@feat/leagues/storage/keptLeagueGame";
import { leagueWayBack } from "@feat/leagues/utils/leagueWayBack";
import { mayReplayLeftGames } from "@feat/leagues/utils/leftGames";
import { playoffsWord } from "@feat/leagues/utils/playoffNames";
import { seasonProgressOf } from "@feat/leagues/utils/seasonProgress";
import { simulationProblem } from "@feat/leagues/utils/simulationProblem";
import { problemText } from "@feat/space/problemText";
import EmptyState from "@shared/components/EmptyState";
import Icon from "@shared/components/Icon";
import { BackBtn, PageContainer, PageHeader } from "@shared/components/PageLayout/styles";
import { leagueGamePath } from "@shared/utils/gamePath";
import { appLog } from "@shared/utils/logger";
import { useNavigate, useParams } from "react-router";
import { useLiveRxQuery } from "rxdb/plugins/react";

import type { LeagueGameLocationState } from "@storage/types";

import ManagedTeam from "./ManagedTeam";
import SeasonName from "./SeasonName";
import SkipAhead from "./SkipAhead";
import {
  AdvanceReadyMsg,
  GameActionRow,
  GameDayRow,
  NavCard,
  NavCardGrid,
  NavCardLink,
  NavCardSub,
  NavCardTitle,
  SeasonMeta,
  SeasonProgress,
  SimulateButton,
  SimulateError,
  SimulateSection,
  StandingsHeading,
} from "./styles";

// ---------------------------------------------------------------------------
// Inner component — requires SeasonContextProvider + RxDatabaseProvider
// ---------------------------------------------------------------------------

const SeasonHomePageInner: React.FunctionComponent = () => {
  const navigate = useNavigate();
  const [back] = React.useState(leagueWayBack);
  const { seasonId } = useParams<{ seasonId: string }>();
  const { season, seasonTeams, loading } = useSeasonContext();
  const series = usePlayoffs(season);

  const [simulating, setSimulating] = React.useState(false);
  const [simError, setSimError] = React.useState<string | null>(null);
  const [nextGameReady, setNextGameReady] = React.useState(false);
  const [nextGameId, setNextGameId] = React.useState<string | null>(null);
  const [hasAdvanced, setHasAdvanced] = React.useState(false);
  const [launchingGame, setLaunchingGame] = React.useState(false);
  const [skippingAhead, setSkippingAhead] = React.useState(false);

  // Find the user's season team if one is configured.
  const userSeasonTeamId = React.useMemo(() => {
    if (!season?.userCustomTeamId) return null;
    return seasonTeams.find((t) => t.customTeamId === season.userCustomTeamId)?.id ?? null;
  }, [season, seasonTeams]);

  const handleSimulateDay = React.useCallback(async () => {
    if (!seasonId) return;
    // Before anything is awaited, so that a second click can't play another day.
    setSimulating(true);
    setHasAdvanced(true);
    if (!(await mayReplayLeftGames({ seasonId, userSeasonTeamId }))) {
      setSimulating(false);
      return;
    }
    setSimError(null);
    setNextGameReady(false);
    setNextGameId(null);
    try {
      if (userSeasonTeamId) {
        const result = await advanceSeason({ seasonId, userSeasonTeamId });
        if (result.nextGameId !== null) {
          setNextGameReady(true);
          setNextGameId(result.nextGameId);
        }
      } else {
        await simulateNextDay(seasonId);
      }
    } catch (err: unknown) {
      const msg = problemText(err, "Unable to simulate games. Please try again.");
      appLog.error("[SeasonHomePage] simulate error:", err);
      setSimError(msg);
    } finally {
      setSimulating(false);
    }
  }, [seasonId, userSeasonTeamId]);

  // The game that was next is played along with the others.
  const handleSkipAheadStart = React.useCallback(() => {
    setHasAdvanced(true);
    setSimError(null);
    setNextGameReady(false);
    setNextGameId(null);
  }, []);

  const nextGameKept = nextGameId === null ? null : keptLeagueGame(nextGameId);

  const handlePlayNextGame = (choice: "manage" | "watch") => {
    if (!nextGameId) return;
    const state: LeagueGameLocationState = { choice };
    navigate(leagueGamePath(nextGameId), { state });
  };

  const handleAutoSimNextGame = React.useCallback(async () => {
    if (!nextGameId || !seasonId || launchingGame) return;
    setLaunchingGame(true);
    setHasAdvanced(true);
    if (!(await mayReplayLeftGames({ seasonId, userSeasonTeamId, ownGameId: nextGameId }))) {
      setLaunchingGame(false);
      return;
    }
    setSimError(null);
    try {
      const simResult = await simulateGame(seasonId, nextGameId);
      const problem = simulationProblem(simResult);
      if (problem) {
        setSimError(problem);
        return;
      }
      if (userSeasonTeamId) {
        const result = await advanceSeason({ seasonId, userSeasonTeamId });
        setNextGameReady(result.nextGameId !== null);
        setNextGameId(result.nextGameId);
      } else {
        await simulateNextDay(seasonId);
        setNextGameReady(false);
        setNextGameId(null);
      }
    } catch (err: unknown) {
      const msg = problemText(err, "Unable to auto-simulate game. Please try again.");
      appLog.error("[SeasonHomePage] auto-sim game error:", err);
      setSimError(msg);
    } finally {
      setLaunchingGame(false);
    }
  }, [launchingGame, nextGameId, seasonId, userSeasonTeamId]);

  // The season's look back takes the place of the buttons that ended it.
  const status = season?.status;
  const [wasActive, setWasActive] = React.useState(false);
  if (status === "active" && !wasActive) setWasActive(true);

  const gamesQuery = React.useMemo(
    () => ({
      selector: { seasonId: seasonId ?? "", status: "completed" as const },
    }),
    [seasonId],
  );

  const { results: gameResults, loading: gamesLoading } = useLiveRxQuery<SeasonGameRecord>({
    collection: "seasonGames",
    query: gamesQuery,
  });

  const completedGames = React.useMemo(
    () => gameResults.map((d) => d.toJSON() as unknown as SeasonGameRecord),
    [gameResults],
  );

  const logos = useSeasonLogos(seasonTeams);

  if (loading || gamesLoading) {
    return (
      <PageContainer data-testid="season-home">
        <PageHeader>
          <BackBtn type="button" onClick={() => navigate(back.to)} aria-label={back.label}>
            {back.text}
          </BackBtn>
        </PageHeader>
        <EmptyState title="Loading…" body="Loading season data." />
      </PageContainer>
    );
  }

  if (!season) {
    return (
      <PageContainer data-testid="season-home">
        <PageHeader>
          <BackBtn type="button" onClick={() => navigate(back.to)} aria-label={back.label}>
            {back.text}
          </BackBtn>
        </PageHeader>
        <EmptyState title="Season not found" body="This season does not exist." />
      </PageContainer>
    );
  }

  const hasPlayoffsBegun = series.length > 0;
  const { day, totalDays, playoffs } = seasonProgressOf(season);

  const hasDivisions = divisionsOf(season).length > 0;
  const standings =
    seasonTeams.length > 0 ? (
      <>
        {hasPlayoffsBegun && <StandingsHeading>Regular season</StandingsHeading>}
        <SeasonStandings
          season={season}
          seasonTeams={seasonTeams}
          games={completedGames}
          hasPlayoffsBegun={hasPlayoffsBegun}
        />
      </>
    ) : (
      <EmptyState
        title="No games played yet"
        body="Standings will appear as games are completed."
      />
    );

  return (
    <PageContainer data-testid="season-home">
      <PageHeader>
        <BackBtn type="button" onClick={() => navigate(back.to)} aria-label={back.label}>
          {back.text}
        </BackBtn>
      </PageHeader>

      <SeasonName season={season} />

      {season.status === "complete" ? (
        <>
          <SeasonRecap season={season} backLabel="Season" takesFocus={wasActive}>
            <NextSteps>
              <NextSeasonButton season={season} />
            </NextSteps>
          </SeasonRecap>
          <LeagueChampions season={season} />
        </>
      ) : (
        <>
          <ManagedTeam
            season={season}
            seasonTeams={seasonTeams}
            userSeasonTeamId={userSeasonTeamId}
            logos={logos}
            disabled={simulating || launchingGame || skippingAhead}
          />

          {season.status === "abandoned" ? (
            <AbandonedSeason season={season}>
              <NextSteps>
                <NextSeasonButton season={season} />
                <StepLink to="/leagues/new">Start a new league</StepLink>
              </NextSteps>
            </AbandonedSeason>
          ) : (
            <SeasonMeta>
              <GameDayRow>{playoffs ?? `Day ${day} / ${totalDays}`}</GameDayRow>
              <SeasonProgress
                value={day}
                max={totalDays}
                aria-label={`Season progress: day ${day} of ${totalDays}`}
              />
            </SeasonMeta>
          )}

          {hasPlayoffsBegun && (
            <Playoffs
              season={season}
              seasonTeams={seasonTeams}
              series={series}
              takesFocus={hasAdvanced}
            />
          )}

          {!hasDivisions && standings}
        </>
      )}

      {season.status === "active" && !hasPlayoffsBegun && (
        <SimulateSection>
          <SimulateButton
            type="button"
            onClick={handleSimulateDay}
            disabled={simulating || launchingGame || skippingAhead}
            data-testid="simulate-day-button"
          >
            {!simulating && <Icon name="play" />}{" "}
            {simulating ? "Simulating…" : userSeasonTeamId ? "Advance Season" : "Simulate Next Day"}
          </SimulateButton>
          {nextGameReady && (
            <>
              <AdvanceReadyMsg data-testid="next-game-ready-msg">
                {nextGameKept
                  ? `Your next game waits in inning ${nextGameKept.inning}.`
                  : "Your next game is ready!"}
              </AdvanceReadyMsg>
              <GameActionRow data-testid="next-game-action-row">
                <GameActionBtn
                  type="button"
                  $variant="primary"
                  onClick={() => handlePlayNextGame("manage")}
                  disabled={launchingGame || simulating || skippingAhead}
                  aria-label={`${nextGameKept?.choice === "manage" ? "Continue" : "Play"} next game in Manager Mode`}
                  data-testid="play-next-game-button"
                >
                  <Icon name="play" />{" "}
                  {nextGameKept?.choice === "manage"
                    ? "Continue in Manager Mode"
                    : "Play in Manager Mode"}
                </GameActionBtn>
                <GameActionBtn
                  type="button"
                  $variant="secondary"
                  onClick={() => handlePlayNextGame("watch")}
                  disabled={launchingGame || simulating || skippingAhead}
                  aria-label={
                    nextGameKept?.choice === "watch"
                      ? "Continue watching next game"
                      : "Watch next game"
                  }
                  data-testid="watch-next-game-button"
                >
                  <Icon name="watch" />{" "}
                  {nextGameKept?.choice === "watch" ? "Continue watching" : "Watch"}
                </GameActionBtn>
                <GameActionBtn
                  type="button"
                  $variant="secondary"
                  onClick={() => {
                    void handleAutoSimNextGame();
                  }}
                  disabled={launchingGame || simulating || skippingAhead}
                  aria-busy={launchingGame}
                  aria-label={launchingGame ? "Auto-simulating game…" : "Auto-simulate next game"}
                  data-testid="auto-sim-next-game-button"
                >
                  {!launchingGame && <Icon name="skip" />}{" "}
                  {launchingGame ? "Simulating…" : "Auto-simulate"}
                </GameActionBtn>
              </GameActionRow>
            </>
          )}
          <SkipAhead
            seasonId={season.id}
            managesTeam={userSeasonTeamId !== null}
            stopsBefore={hasPlayoffs(season) ? playoffsWord(season) : null}
            daysLeft={totalDays - season.currentGameDay}
            disabled={simulating || launchingGame}
            onBusy={setSkippingAhead}
            onStart={handleSkipAheadStart}
          />
          {simError !== null && <SimulateError>{simError}</SimulateError>}
        </SimulateSection>
      )}

      {/* Four tables would push the button of every day off the screen. */}
      {hasDivisions && season.status !== "complete" && standings}

      <NavCardGrid>
        <NavCard>
          <NavCardLink
            href={`/leagues/${seasonId}/schedule`}
            onClick={(e: React.MouseEvent) => {
              e.preventDefault();
              navigate(`/leagues/${seasonId}/schedule`);
            }}
            data-testid="season-nav-schedule"
          >
            <NavCardTitle>Schedule</NavCardTitle>
            <NavCardSub>Full day-by-day schedule and results</NavCardSub>
          </NavCardLink>
        </NavCard>
      </NavCardGrid>
    </PageContainer>
  );
};

// ---------------------------------------------------------------------------
// Route wrapper — provides DB + RxDatabaseProvider via SeasonContextProvider
// ---------------------------------------------------------------------------

const SeasonHomePage: React.FunctionComponent = () => {
  return (
    <SeasonContextProvider>
      <SeasonHomePageInner />
    </SeasonContextProvider>
  );
};

export default SeasonHomePage;
