/**
 * SeasonPlayerPage — /leagues/:seasonId/teams/:seasonTeamId/players/:playerId
 *
 * A player's stats, reached from a league team: this season first, the whole career one tap away.
 * Who the player is comes from the roster the season locked in, so the page also works for players
 * without games and for teams that were deleted since.
 */
import * as React from "react";

import { isPlayoffGame, rowsOfSeason } from "@blipit/league";
import PlayerStatsTabs from "@feat/careerStats/pages/PlayerCareerPage/PlayerStatsTabs";
import {
  NavBtn,
  NavRow,
  PlayerCareerContainer,
  PlayerName,
  PlayerRoleLabel,
  TabBar,
  TabBtn,
} from "@feat/careerStats/pages/PlayerCareerPage/styles";
import { usePlayerGameRows } from "@feat/careerStats/pages/PlayerCareerPage/usePlayerCareerData";
import type { SeasonGameRecord } from "@feat/league/storage/types";
import { SeasonContextProvider, useSeasonContext } from "@feat/leagues/context/SeasonContext";
import { usePlayoffs } from "@feat/leagues/hooks/usePlayoffs";
import { useSeasonShirtNumbers } from "@feat/leagues/hooks/useSeasonShirtNumbers";
import { useStoredRecords } from "@feat/leagues/hooks/useStoredRecords";
import type { SeasonPlayerLocationState } from "@feat/leagues/utils/leaguePaths";
import { seasonPlayerPath, seasonTeamPath } from "@feat/leagues/utils/leaguePaths";
import { playoffsWord } from "@feat/leagues/utils/playoffNames";
import { seasonTeamName, seasonTeamPlayers } from "@feat/leagues/utils/seasonTeam";
import EmptyState from "@shared/components/EmptyState";
import { BackBtn, PageHeader } from "@shared/components/PageLayout/styles";
import ShirtNumber from "@shared/components/ShirtNumber";
import { useLocation, useNavigate, useParams } from "react-router";

import type { TeamPlayer } from "@storage/types";

type Scope = "season" | "playoffs" | "career";

const PlayerStats: React.FunctionComponent<{
  seasonId: string;
  player: TeamPlayer;
  scope: Scope;
  playoffsName: string;
  teamNames: ReadonlyMap<string, string>;
}> = ({ seasonId, player, scope, playoffsName, teamNames }) => {
  const { loading: rowsLoading, battingRows, pitchingRows } = usePlayerGameRows(player.id);
  const query = React.useMemo(
    () => ({ selector: { seasonId, status: "completed" as const } }),
    [seasonId],
  );
  const { records, loading: gamesLoading } = useStoredRecords<SeasonGameRecord>(
    "seasonGames",
    query,
  );
  // As in the record books, the playoffs have numbers of their own.
  const games = records.filter((game) => isPlayoffGame(game) === (scope === "playoffs"));
  const shared = {
    loading: rowsLoading || gamesLoading,
    rosterRole: player.role,
    teamNames,
  };

  if (scope === "career") {
    return <PlayerStatsTabs {...shared} battingRows={battingRows} pitchingRows={pitchingRows} />;
  }
  return (
    <PlayerStatsTabs
      {...shared}
      battingRows={rowsOfSeason(battingRows, games)}
      pitchingRows={rowsOfSeason(pitchingRows, games)}
      totalsLabel={scope === "playoffs" ? `Totals in the ${playoffsName}` : "Season Totals"}
      emptyText={
        scope === "playoffs" ? `Didn't play in the ${playoffsName}.` : "No stats yet this season."
      }
      // The playoffs have no days of the season. Their games are listed by date.
      gameDays={
        scope === "playoffs"
          ? undefined
          : new Map(games.map(({ id, gameDay }) => [id, gameDay + 1]))
      }
    />
  );
};

const SeasonPlayerPageInner: React.FunctionComponent = () => {
  const navigate = useNavigate();
  const { seasonId = "", seasonTeamId = "", playerId } = useParams();
  const { season, seasonTeams, loading } = useSeasonContext();
  const [scope, setScope] = React.useState<Scope>("season");
  const playoffs = usePlayoffs(season);
  const isTeamInPlayoffs = playoffs.some(({ higherSeed, lowerSeed }) =>
    [higherSeed, lowerSeed].includes(seasonTeamId),
  );
  const playoffsName = playoffsWord(season ?? {});

  const team = seasonTeams.find(({ id }) => id === seasonTeamId);
  const numbers = useSeasonShirtNumbers(team);
  const players = team ? seasonTeamPlayers(team) : [];
  const index = players.findIndex(({ id }) => id === playerId);
  const player = players[index];
  const previous = players[index - 1];
  const next = players[index + 1];
  const teamNames = React.useMemo(
    () => new Map(seasonTeams.map((t) => [t.customTeamId, seasonTeamName(t)])),
    [seasonTeams],
  );

  const state = useLocation().state as SeasonPlayerLocationState;
  const backLabel = state?.openedFrom ?? (team ? seasonTeamName(team) : "Team");

  // Players replace each other in the history, so the page before is always the one to go back to.
  const goBack = () =>
    state?.openedFrom ? navigate(-1) : navigate(seasonTeamPath(seasonId, seasonTeamId));

  // Replaces the address, so that the phone's Back button leads out from any player.
  const showPlayer = ({ id }: TeamPlayer) =>
    navigate(seasonPlayerPath(seasonId, seasonTeamId, id), { replace: true, state });

  return (
    <PlayerCareerContainer data-testid="season-player">
      <PageHeader>
        <BackBtn type="button" onClick={goBack} aria-label={`Back to ${backLabel}`}>
          ← {backLabel}
        </BackBtn>
      </PageHeader>

      {loading && <EmptyState title="Loading…" body="Loading player stats." />}
      {!loading && !player && (
        <EmptyState title="Player not found" body="This player isn't on the team this season." />
      )}
      {!loading && player && (
        <>
          <NavRow>
            <NavBtn
              type="button"
              disabled={!previous}
              onClick={() => showPlayer(previous)}
              aria-label="Previous player"
            >
              ← Prev
            </NavBtn>
            <NavBtn
              type="button"
              disabled={!next}
              onClick={() => showPlayer(next)}
              aria-label="Next player"
            >
              Next →
            </NavBtn>
          </NavRow>
          <PlayerName>
            <ShirtNumber value={numbers.get(player.id)} />
            {player.name}
          </PlayerName>
          <PlayerRoleLabel>{player.pitchingRole || player.position || player.role}</PlayerRoleLabel>
          <TabBar role="group" aria-label="Games to count">
            <TabBtn
              type="button"
              $active={scope === "season"}
              aria-pressed={scope === "season"}
              onClick={() => setScope("season")}
            >
              This season
            </TabBtn>
            {isTeamInPlayoffs && (
              <TabBtn
                type="button"
                $active={scope === "playoffs"}
                aria-pressed={scope === "playoffs"}
                onClick={() => setScope("playoffs")}
              >
                The {playoffsName}
              </TabBtn>
            )}
            <TabBtn
              type="button"
              $active={scope === "career"}
              aria-pressed={scope === "career"}
              onClick={() => setScope("career")}
            >
              Career
            </TabBtn>
          </TabBar>
          <PlayerStats
            key={player.id}
            seasonId={seasonId}
            player={player}
            scope={scope}
            playoffsName={playoffsName}
            teamNames={teamNames}
          />
        </>
      )}
    </PlayerCareerContainer>
  );
};

const SeasonPlayerPage: React.FunctionComponent = () => (
  <SeasonContextProvider>
    <SeasonPlayerPageInner />
  </SeasonContextProvider>
);

export default SeasonPlayerPage;
