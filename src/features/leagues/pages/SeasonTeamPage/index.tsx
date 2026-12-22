import * as React from "react";

import { isPlayoffGame, playoffGameOf, resolveRole } from "@blipit/league";
import { getPitcherFatigueConstants } from "@feat/league/ruleset/pitcherFatigueConstants";
import type {
  SeasonGameRecord,
  SeasonPlayerStateRecord,
  SeasonTeamRecord,
} from "@feat/league/storage/types";
import TeamName from "@feat/leagues/components/TeamName";
import { SeasonContextProvider, useSeasonContext } from "@feat/leagues/context/SeasonContext";
import { useReturnToSpot } from "@feat/leagues/hooks/useReturnToSpot";
import { useSeasonLogos } from "@feat/leagues/hooks/useSeasonLogos";
import { useSeasonShirtNumbers } from "@feat/leagues/hooks/useSeasonShirtNumbers";
import { useStoredRecords } from "@feat/leagues/hooks/useStoredRecords";
import { finalScoreOf } from "@feat/leagues/storage/gameBreakdown";
import {
  type GameBreakdownLocationState,
  gameBreakdownPath,
} from "@feat/leagues/utils/gameBreakdownPath";
import { type SeasonPlayerLocationState, seasonPlayerPath } from "@feat/leagues/utils/leaguePaths";
import { playoffGameName, roundNames } from "@feat/leagues/utils/playoffNames";
import { seasonTeamName } from "@feat/leagues/utils/seasonTeam";
import { type SeasonTeamNames, seasonTeamNames } from "@feat/leagues/utils/seasonTeamNames";
import TeamLogo from "@feat/teamLogos/components/TeamLogo";
import EmptyState from "@shared/components/EmptyState";
import { BackBtn, PageContainer, PageHeader } from "@shared/components/PageLayout/styles";
import ShirtNumber from "@shared/components/ShirtNumber";
import StatusPill from "@shared/components/StatusPill";
import { useNavigate, useParams } from "react-router";

import { GameLink, LinkText, PageTitle, PitcherList, PitcherName, PitcherRole, PitcherRow, PlayerLink, RecordLine, ResultChip, ResultsTable, ResultsTd, ResultsTh, ResultsTr, SectionHeading, TeamHeader } from "./styles"; // prettier-ignore

const UNKNOWN_OPPONENT: SeasonTeamNames = { full: "Opponent", short: "OPP" };

const RESULT_WORDS = { W: "won", L: "lost", T: "tied" };

const gameRowId = (gameId: string) => `team-game-${gameId}`;

type RosterPlayerProps = {
  id: unknown;
  number?: number;
  name: string;
  role: string;
  teamName: string;
  /** Gets the id of the element that was opened, to return to it. */
  onOpen: (event: React.MouseEvent, elementId: string) => void;
};

/** A player's name and position, which open the player's stats. */
const RosterPlayer: React.FunctionComponent<RosterPlayerProps> = ({
  id,
  number,
  name,
  role,
  teamName,
  onOpen,
}) => {
  const { seasonId = "", seasonTeamId = "" } = useParams();
  const label = (
    <>
      <PitcherName>
        <ShirtNumber value={number} />
        <LinkText>{name}</LinkText>
      </PitcherName>
      <PitcherRole>{role}</PitcherRole>
    </>
  );
  // Without an ID there are no stats to look up.
  if (typeof id !== "string" || !id) return label;
  const elementId = `team-player-${id}`;
  const state: SeasonPlayerLocationState = { openedFrom: teamName };
  return (
    <PlayerLink
      id={elementId}
      to={seasonPlayerPath(seasonId, seasonTeamId, id)}
      state={state}
      onClick={(event) => onOpen(event, elementId)}
    >
      {label}
    </PlayerLink>
  );
};

// ---------------------------------------------------------------------------
// Inner component — requires SeasonContextProvider
// ---------------------------------------------------------------------------

const SeasonTeamPageInner: React.FunctionComponent = () => {
  const navigate = useNavigate();
  const { seasonId, seasonTeamId } = useParams<{ seasonId: string; seasonTeamId: string }>();
  const { season, seasonTeams, loading } = useSeasonContext();

  const gamesQuery = React.useMemo(
    () => ({
      selector: {
        seasonId: seasonId ?? "",
        $or: [{ homeSeasonTeamId: seasonTeamId ?? "" }, { awaySeasonTeamId: seasonTeamId ?? "" }],
      },
      sort: [{ gameDay: "asc" as const }],
    }),
    [seasonId, seasonTeamId],
  );

  const { records: games, loading: gamesLoading } = useStoredRecords<SeasonGameRecord>(
    "seasonGames",
    gamesQuery,
  );

  const playerStateQuery = React.useMemo(
    () => ({
      selector: { seasonId: seasonId ?? "", seasonTeamId: seasonTeamId ?? "" },
    }),
    [seasonId, seasonTeamId],
  );

  const { records: playerStates, loading: playerStatesLoading } =
    useStoredRecords<SeasonPlayerStateRecord>("seasonPlayerState", playerStateQuery);

  const teamRecord = React.useMemo<SeasonTeamRecord | null>(
    () => seasonTeams.find((t) => t.id === seasonTeamId) ?? null,
    [seasonTeams, seasonTeamId],
  );

  const logos = useSeasonLogos(seasonTeams);

  const teamNamesById = React.useMemo(
    () => new Map(seasonTeams.map((team) => [team.id, seasonTeamNames(team)])),
    [seasonTeams],
  );

  const allLoaded = !loading && !gamesLoading && !playerStatesLoading;
  const { pageRef, rememberSpot } = useReturnToSpot(allLoaded ? 1 : 0);

  const handleOpen = (event: React.MouseEvent, elementId: string) => {
    // The second tap of a double tap would open the page twice, and Back would seem stuck.
    if (event.detail > 1) event.preventDefault();
    const opensElsewhere = event.ctrlKey || event.metaKey || event.shiftKey;
    if (!opensElsewhere) rememberSpot(elementId);
  };

  const numbers = useSeasonShirtNumbers(teamRecord);
  const numberOf = ({ id }: Record<string, unknown>): number | undefined =>
    typeof id === "string" ? numbers.get(id) : undefined;

  if (!allLoaded) {
    return (
      <PageContainer data-testid="season-team">
        <PageHeader>
          <BackBtn
            type="button"
            onClick={() => navigate(`/leagues/${seasonId}`)}
            aria-label="Back to season"
          >
            ← Season
          </BackBtn>
        </PageHeader>
        <EmptyState title="Loading…" body="Loading team data." />
      </PageContainer>
    );
  }

  if (!season || !teamRecord) {
    return (
      <PageContainer data-testid="season-team">
        <PageHeader>
          <BackBtn
            type="button"
            onClick={() => navigate(`/leagues/${seasonId}`)}
            aria-label="Back to season"
          >
            ← Season
          </BackBtn>
        </PageHeader>
        <EmptyState title="Team not found" body="This team does not exist in the season." />
      </PageContainer>
    );
  }

  const teamName = seasonTeamName(teamRecord);
  const snap = teamRecord.rosterSnapshot as Record<string, unknown>;
  const completedGames = games.filter((g) => g.status === "completed");

  let wins = 0;
  let losses = 0;
  let ties = 0;

  // The record is the one in the standings, which the final doesn't change.
  for (const g of completedGames.filter((game) => !isPlayoffGame(game))) {
    const bs = g.boxscore as Record<string, unknown> | null | undefined;
    const homeScore = bs && typeof bs.homeScore === "number" ? bs.homeScore : null;
    const awayScore = bs && typeof bs.awayScore === "number" ? bs.awayScore : null;
    if (homeScore === null || awayScore === null) continue;

    const isHome = g.homeSeasonTeamId === seasonTeamId;
    const myScore = isHome ? homeScore : awayScore;
    const oppScore = isHome ? awayScore : homeScore;

    if (myScore > oppScore) wins++;
    else if (myScore < oppScore) losses++;
    else ties++;
  }

  // Build pitcher fatigue display from rosterSnapshot + live playerState docs.
  const rosterPitchers = Array.isArray(snap.pitchers)
    ? (snap.pitchers as Array<Record<string, unknown>>)
    : [];
  const playerStateById = new Map(playerStates.map((ps) => [ps.playerId, ps]));
  const fatigueConstants = getPitcherFatigueConstants(season.rulesetVersion ?? 1);

  // Lineup and bench from rosterSnapshot.
  const rosterLineup = Array.isArray(snap.lineup)
    ? (snap.lineup as Array<Record<string, unknown>>)
    : [];
  const rosterBench = Array.isArray(snap.bench)
    ? (snap.bench as Array<Record<string, unknown>>)
    : [];

  return (
    <PageContainer ref={pageRef} data-testid="season-team">
      <PageHeader>
        <BackBtn
          type="button"
          onClick={() => navigate(`/leagues/${seasonId}`)}
          aria-label="Back to season"
        >
          ← {season.name}
        </BackBtn>
      </PageHeader>

      <TeamHeader>
        <TeamLogo team={logos.get(teamRecord.id)} size={88} />
        <div>
          <PageTitle>{teamName}</PageTitle>
          <RecordLine>
            {wins}–{losses}
            {ties > 0 ? `–${ties}` : ""}
          </RecordLine>
        </div>
      </TeamHeader>

      {rosterLineup.length > 0 && (
        <>
          <SectionHeading>Lineup</SectionHeading>
          <PitcherList aria-label="Starting lineup">
            {rosterLineup.map((player, i) => {
              const playerName = typeof player.name === "string" ? player.name : `Player ${i + 1}`;
              const position = typeof player.position === "string" ? player.position : "";
              return (
                <PitcherRow key={`lineup-${i}`}>
                  <RosterPlayer
                    id={player.id}
                    number={numberOf(player)}
                    name={playerName}
                    role={position}
                    teamName={teamName}
                    onOpen={handleOpen}
                  />
                </PitcherRow>
              );
            })}
          </PitcherList>
        </>
      )}

      {rosterBench.length > 0 && (
        <>
          <SectionHeading>Bench</SectionHeading>
          <PitcherList aria-label="Bench players">
            {rosterBench.map((player, i) => {
              const playerName = typeof player.name === "string" ? player.name : `Player ${i + 1}`;
              const position = typeof player.position === "string" ? player.position : "";
              return (
                <PitcherRow key={`bench-${i}`}>
                  <RosterPlayer
                    id={player.id}
                    number={numberOf(player)}
                    name={playerName}
                    role={position}
                    teamName={teamName}
                    onOpen={handleOpen}
                  />
                </PitcherRow>
              );
            })}
          </PitcherList>
        </>
      )}

      {rosterPitchers.length > 0 && (
        <>
          <SectionHeading>Pitchers</SectionHeading>
          <PitcherList aria-label="Pitcher availability">
            {rosterPitchers.map((pitcher) => {
              const playerId = typeof pitcher.id === "string" ? pitcher.id : "";
              const pitcherName = typeof pitcher.name === "string" ? pitcher.name : playerId;
              const role =
                typeof pitcher.pitchingRole === "string"
                  ? pitcher.pitchingRole
                  : resolveRole(playerId, snap);
              const ps = playerStateById.get(playerId);
              const availability = ps?.pitcherAvailability ?? 1.0;
              const daysRest = ps?.pitcherDaysRest ?? 0;
              const pillVariant =
                availability >= fatigueConstants.spEligibilityThreshold
                  ? "fresh"
                  : availability >= 0.25
                    ? "tired"
                    : "spent";
              const pillTooltip = `${daysRest} day${daysRest === 1 ? "" : "s"} rest · availability ${Math.round(availability * 100)}%`;
              return (
                <PitcherRow key={playerId || pitcherName}>
                  <RosterPlayer
                    id={playerId}
                    number={numberOf(pitcher)}
                    name={pitcherName}
                    role={role}
                    teamName={teamName}
                    onOpen={handleOpen}
                  />
                  <StatusPill variant={pillVariant} title={pillTooltip} />
                </PitcherRow>
              );
            })}
          </PitcherList>
        </>
      )}

      <SectionHeading>Results</SectionHeading>
      {completedGames.length === 0 ? (
        <EmptyState
          title="No games played yet"
          body="Results will appear as games are completed."
        />
      ) : (
        <ResultsTable aria-label="Game results">
          <thead>
            <tr>
              <ResultsTh scope="col">Day</ResultsTh>
              <ResultsTh scope="col">Opponent</ResultsTh>
              <ResultsTh scope="col">Score</ResultsTh>
              <ResultsTh scope="col">Result</ResultsTh>
            </tr>
          </thead>
          <tbody>
            {completedGames.map((g) => {
              const isHome = g.homeSeasonTeamId === seasonTeamId;
              const opponent =
                teamNamesById.get(isHome ? g.awaySeasonTeamId : g.homeSeasonTeamId) ??
                UNKNOWN_OPPONENT;
              const finalScore = finalScoreOf(g);
              const myScore = isHome ? finalScore?.homeScore : finalScore?.awayScore;
              const oppScore = isHome ? finalScore?.awayScore : finalScore?.homeScore;

              let result: "W" | "L" | "T" = "T";
              if (myScore !== undefined && oppScore !== undefined) {
                if (myScore > oppScore) result = "W";
                else if (myScore < oppScore) result = "L";
              }

              const playoffGame = playoffGameOf(g);
              const dayLabel = playoffGame
                ? playoffGameName(season, playoffGame)
                : `Day ${g.gameDay + 1}`;
              const day = playoffGame
                ? `${roundNames(season, playoffGame.round).short} ${playoffGame.number}`
                : g.gameDay + 1;
              const score = finalScore ? `${myScore}–${oppScore}` : "—";
              const state: GameBreakdownLocationState = { openedFrom: teamName };

              return (
                <ResultsTr key={g.id} id={gameRowId(g.id)} $opens={finalScore !== null}>
                  <ResultsTd>{day}</ResultsTd>
                  <ResultsTd>
                    {finalScore ? (
                      <GameLink
                        to={gameBreakdownPath(season.id, g.id)}
                        state={state}
                        onClick={(event) => handleOpen(event, gameRowId(g.id))}
                        aria-label={`${dayLabel}, ${opponent.full}, ${score}, ${RESULT_WORDS[result]}. Open the box score`}
                      >
                        <TeamName names={opponent} />
                      </GameLink>
                    ) : (
                      <TeamName names={opponent} />
                    )}
                  </ResultsTd>
                  <ResultsTd>{score}</ResultsTd>
                  <ResultsTd>
                    {finalScore && <ResultChip $result={result}>{result}</ResultChip>}
                  </ResultsTd>
                </ResultsTr>
              );
            })}
          </tbody>
        </ResultsTable>
      )}
    </PageContainer>
  );
};

// ---------------------------------------------------------------------------
// Route wrapper — provides DB + RxDatabaseProvider via SeasonContextProvider
// ---------------------------------------------------------------------------

const SeasonTeamPage: React.FunctionComponent = () => (
  <SeasonContextProvider>
    <SeasonTeamPageInner />
  </SeasonContextProvider>
);

export default SeasonTeamPage;
