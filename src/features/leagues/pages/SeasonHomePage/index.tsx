import * as React from "react";

import { hasPlayoffs, hasSemifinals, type TieBreak } from "@blipit/league";
import { advanceSeason, simulateGame, simulateNextDay } from "@feat/league/storage/leagueStore";
import type { SeasonGameRecord, SeasonTeamRecord } from "@feat/league/storage/types";
import { deriveStandings } from "@feat/league/utils/deriveStandings";
import Playoffs from "@feat/leagues/components/Playoffs";
import { GameActionBtn } from "@feat/leagues/components/styles";
import { SeasonContextProvider, useSeasonContext } from "@feat/leagues/context/SeasonContext";
import { usePlayoffs } from "@feat/leagues/hooks/usePlayoffs";
import { keptLeagueGame } from "@feat/leagues/storage/keptLeagueGame";
import { mayReplayLeftGames } from "@feat/leagues/utils/leftGames";
import { playoffsWord } from "@feat/leagues/utils/playoffNames";
import { seasonProgressOf } from "@feat/leagues/utils/seasonProgress";
import { simulationProblem } from "@feat/leagues/utils/simulationProblem";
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
  ChampionBanner,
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
  StandingsRow,
  StandingsTable,
  StandingsTd,
  StandingsTeamName,
  StandingsTh,
  TieNote,
  YourTeam,
} from "./styles";

const WON_BY: Record<TieBreak, string> = {
  "head-to-head": "on the games between the level teams",
  "run-differential": "on run differential",
  "coin-flip": "on a coin flip",
};

// ---------------------------------------------------------------------------
// Inner component — requires SeasonContextProvider + RxDatabaseProvider
// ---------------------------------------------------------------------------

const SeasonHomePageInner: React.FunctionComponent = () => {
  const navigate = useNavigate();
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
      const msg =
        err instanceof Error ? err.message : "Unable to simulate games. Please try again.";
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
      const msg =
        err instanceof Error ? err.message : "Unable to auto-simulate game. Please try again.";
      appLog.error("[SeasonHomePage] auto-sim game error:", err);
      setSimError(msg);
    } finally {
      setLaunchingGame(false);
    }
  }, [launchingGame, nextGameId, seasonId, userSeasonTeamId]);

  // The banner is above the buttons, so on a small screen the end of the season would go unseen.
  const championRef = React.useRef<HTMLDivElement>(null);
  const status = season?.status;
  const earlierStatusRef = React.useRef(status);
  React.useEffect(() => {
    if (earlierStatusRef.current === "active" && status === "complete") {
      championRef.current?.focus();
    }
    earlierStatusRef.current = status;
  }, [status]);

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

  const seasonTeamIds = React.useMemo(
    () => seasonTeams.map((t: SeasonTeamRecord) => t.id),
    [seasonTeams],
  );

  const rulesetVersion = season?.rulesetVersion ?? 1;
  const standings = React.useMemo(
    () => deriveStandings(completedGames, seasonTeamIds, rulesetVersion),
    [completedGames, seasonTeamIds, rulesetVersion],
  );

  // Build a lookup map: seasonTeamId → customTeamId → team name from rosterSnapshot
  const teamNameById = React.useMemo(() => {
    const map: Record<string, string> = {};
    for (const t of seasonTeams) {
      const snap = t.rosterSnapshot as Record<string, unknown>;
      const city = typeof snap.city === "string" && snap.city ? snap.city : "";
      const snapName = typeof snap.name === "string" ? snap.name : t.customTeamId;
      map[t.id] = city ? `${city} ${snapName}` : snapName;
    }
    return map;
  }, [seasonTeams]);

  if (loading || gamesLoading) {
    return (
      <PageContainer data-testid="season-home">
        <PageHeader>
          <BackBtn type="button" onClick={() => navigate("/leagues")} aria-label="Back to leagues">
            ← Leagues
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
          <BackBtn type="button" onClick={() => navigate("/leagues")} aria-label="Back to leagues">
            ← Leagues
          </BackBtn>
        </PageHeader>
        <EmptyState title="Season not found" body="This season does not exist." />
      </PageContainer>
    );
  }

  // Only seasons that count the games between tied teams say what settled a tie.
  const isTieShown = standings.some(({ wonTieBy, winPct }) => wonTieBy !== undefined && winPct > 0);
  const championName =
    season.status === "complete" && season.championTeamId
      ? (teamNameById[season.championTeamId] ?? null)
      : null;
  // A tie matters most where it decides the title, or the last place in the playoffs.
  const [leader] = standings;
  const lastIn = standings.at(hasSemifinals(season) ? 3 : 1);
  const hasPlayoffsBegun = series.length > 0;
  let tieStory: string | null = null;
  if (hasPlayoffsBegun && lastIn?.wonTieBy) {
    tieStory = `${teamNameById[lastIn.seasonTeamId] ?? "The last team"} reached the ${playoffsWord(season)} ${WON_BY[lastIn.wonTieBy]}.`;
  } else if (!hasPlayoffsBegun && championName && leader?.wonTieBy) {
    tieStory = `${championName} won the title ${WON_BY[leader.wonTieBy]}.`;
  }
  const { day, totalDays, playoffs } = seasonProgressOf(season);

  return (
    <PageContainer data-testid="season-home">
      <PageHeader>
        <BackBtn type="button" onClick={() => navigate("/leagues")} aria-label="Back to leagues">
          ← Leagues
        </BackBtn>
      </PageHeader>

      <SeasonName season={season} />

      <ManagedTeam
        season={season}
        seasonTeams={seasonTeams}
        userSeasonTeamId={userSeasonTeamId}
        disabled={simulating || launchingGame}
      />

      {championName !== null && (
        <ChampionBanner ref={championRef} tabIndex={-1} role="status" aria-label="Season champion">
          <Icon name="trophy" /> Champion: {championName}
        </ChampionBanner>
      )}

      <SeasonMeta>
        <GameDayRow>{playoffs ?? `Day ${day} / ${totalDays}`}</GameDayRow>
        <SeasonProgress
          value={day}
          max={totalDays}
          aria-label={`Season progress: day ${day} of ${totalDays}`}
        />
      </SeasonMeta>

      {hasPlayoffsBegun && (
        <Playoffs
          season={season}
          seasonTeams={seasonTeams}
          series={series}
          takesFocus={hasAdvanced}
        />
      )}

      {standings.length > 0 ? (
        <>
          {hasPlayoffsBegun && <StandingsHeading>Regular season</StandingsHeading>}
          <StandingsTable aria-label="Standings">
            <thead>
              <tr>
                <StandingsTh scope="col">Team</StandingsTh>
                <StandingsTh scope="col" aria-label="Wins">
                  W
                </StandingsTh>
                <StandingsTh scope="col" aria-label="Losses">
                  L
                </StandingsTh>
                <StandingsTh scope="col" aria-label="Win percentage">
                  PCT
                </StandingsTh>
                <StandingsTh scope="col" aria-label="Run differential">
                  RD
                </StandingsTh>
              </tr>
            </thead>
            <tbody>
              {standings.map((row, i) => {
                const teamPath = `/leagues/${seasonId}/teams/${row.seasonTeamId}`;
                return (
                  <StandingsRow
                    key={row.seasonTeamId}
                    $rank={i}
                    onClick={() => navigate(teamPath)}
                    onKeyDown={(e: React.KeyboardEvent) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        navigate(teamPath);
                      }
                    }}
                    tabIndex={0}
                    title="View team"
                  >
                    <StandingsTd>
                      <StandingsTeamName>{teamNameById[row.seasonTeamId] ?? "—"}</StandingsTeamName>
                      {row.seasonTeamId === userSeasonTeamId && <YourTeam> Your team</YourTeam>}
                    </StandingsTd>
                    <StandingsTd>{row.wins}</StandingsTd>
                    <StandingsTd>{row.losses}</StandingsTd>
                    <StandingsTd>{row.winPct.toFixed(3).replace(/^0/, "")}</StandingsTd>
                    <StandingsTd>
                      {row.runDifferential >= 0 ? "+" : ""}
                      {row.runDifferential}
                    </StandingsTd>
                  </StandingsRow>
                );
              })}
            </tbody>
          </StandingsTable>
          {isTieShown && (
            <TieNote>
              {tieStory && `${tieStory} `}
              Teams level on PCT are ordered by their games against each other, then by run
              differential (RD), then by a coin flip. Three or more level teams are compared as a
              group.
            </TieNote>
          )}
        </>
      ) : (
        <EmptyState
          title="No games played yet"
          body="Standings will appear as games are completed."
        />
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
