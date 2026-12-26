/**
 * SeasonPlayerPage — /leagues/:seasonId/teams/:seasonTeamId/players/:playerId
 *
 * A player's card, reached from a league team: this season's games are picked first.
 * Who the player is comes from the roster the season locked in, so the page also works for players
 * without games and for teams that were deleted since.
 */
import * as React from "react";

import { usePlayerRecord } from "@feat/careerStats/hooks/usePlayerRecord";
import PlayerRecordView from "@feat/careerStats/pages/PlayerCareerPage/PlayerRecordView";
import {
  NavBtn,
  NavRow,
  PlayerCareerContainer,
} from "@feat/careerStats/pages/PlayerCareerPage/styles";
import { seasonChoice } from "@feat/careerStats/utils/gameChoices";
import { SeasonContextProvider, useSeasonContext } from "@feat/leagues/context/SeasonContext";
import { useSeasonShirtNumbers } from "@feat/leagues/hooks/useSeasonShirtNumbers";
import { useStoredRecords } from "@feat/leagues/hooks/useStoredRecords";
import type { SeasonPlayerLocationState } from "@feat/leagues/utils/leaguePaths";
import { seasonPlayerPath, seasonTeamPath } from "@feat/leagues/utils/leaguePaths";
import { seasonTeamName, seasonTeamPlayers } from "@feat/leagues/utils/seasonTeam";
import { seasonTeamLogo } from "@feat/leagues/utils/seasonTeamLogo";
import EmptyState from "@shared/components/EmptyState";
import { BackBtn, PageHeader } from "@shared/components/PageLayout/styles";
import { useLocation, useNavigate, useParams } from "react-router";

import type { TeamPlayer, TeamRecord } from "@storage/types";

const SeasonPlayerPageInner: React.FunctionComponent = () => {
  const navigate = useNavigate();
  const { seasonId = "", seasonTeamId = "", playerId } = useParams();
  const { seasonTeams, loading } = useSeasonContext();

  const team = seasonTeams.find(({ id }) => id === seasonTeamId);
  const numbers = useSeasonShirtNumbers(team);
  const clubQuery = React.useMemo(
    () => ({ selector: { id: team?.customTeamId ?? "" } }),
    [team?.customTeamId],
  );
  const { records: clubs } = useStoredRecords<TeamRecord>("teams", clubQuery);
  const players = team ? seasonTeamPlayers(team) : [];
  const index = players.findIndex(({ id }) => id === playerId);
  const player = players[index];
  const previous = players[index - 1];
  const next = players[index + 1];
  const { loading: recordLoading, record } = usePlayerRecord(player?.id);
  const teamNames = React.useMemo(
    () => new Map(seasonTeams.map((t) => [t.customTeamId, seasonTeamName(t)])),
    [seasonTeams],
  );

  const location = useLocation();
  const state = location.state as SeasonPlayerLocationState;
  const backLabel = state?.openedFrom ?? (team ? seasonTeamName(team) : "Team");

  // Players replace each other in the history, so the page before is always the one to go back to.
  const goBack = () =>
    state?.openedFrom ? navigate(-1) : navigate(seasonTeamPath(seasonId, seasonTeamId));

  // Replaces the address, so that the phone's Back button leads out from any player.
  const showPlayer = ({ id }: TeamPlayer) =>
    navigate(seasonPlayerPath(seasonId, seasonTeamId, id) + location.search, {
      replace: true,
      state,
    });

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
              ← Previous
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
          {!recordLoading && team && (
            <PlayerRecordView
              key={player.id}
              player={{
                name: player.name,
                number: numbers.get(player.id),
                teamName: seasonTeamName(team),
                position: player.pitchingRole || player.position || player.role,
                handedness: player.handedness,
                role: player.role,
              }}
              team={clubs[0] ?? seasonTeamLogo(team)}
              record={record}
              defaultChoice={seasonChoice(seasonId)}
              teamNames={teamNames}
            />
          )}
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
