/**
 * PlayerCareerPage — /stats/:teamId/players/:playerId
 *
 * Route shell: delegates data-loading to `usePlayerCareerData` and
 * renders layout + the player's card and games.
 */
import * as React from "react";

import { BackBtn, PageHeader } from "@shared/components/PageLayout/styles";
import { useLocation, useNavigate, useParams } from "react-router";

import PlayerRecordView from "./PlayerRecordView";
import { NavBtn, NavRow, PlayerCareerContainer } from "./styles";
import { usePlayerCareerData } from "./usePlayerCareerData";

/** `navigate(path, { state })` from the team's career stats. */
export type PlayerCareerLocationState = { isFromTeam: true } | null;

const PlayerCareerPage: React.FunctionComponent = () => {
  const navigate = useNavigate();
  const { teamId, playerId } = useParams<{ teamId?: string; playerId?: string }>();

  const { loading, record, player, teamDoc, rosterPlayerKeys, prevKey, nextKey, navigateToPlayer } =
    usePlayerCareerData(playerId);

  // Opened from the team's stats, Back returns to that very visit, with its place and its games.
  const isFromTeam = (useLocation().state as PlayerCareerLocationState)?.isFromTeam;
  const goBack = () => {
    if (isFromTeam) navigate(-1);
    else navigate(teamId ? `/stats/${encodeURIComponent(teamId)}` : "/stats");
  };

  return (
    <PlayerCareerContainer data-testid="player-career-page">
      <PageHeader>
        <BackBtn type="button" onClick={goBack} aria-label="Go back">
          ← Back
        </BackBtn>
      </PageHeader>

      {rosterPlayerKeys.length > 0 && (
        <NavRow>
          <NavBtn
            type="button"
            disabled={prevKey === null}
            onClick={() => prevKey && navigateToPlayer(prevKey)}
            data-testid="player-career-prev"
            aria-label="Previous player"
          >
            ← Prev
          </NavBtn>
          <NavBtn
            type="button"
            disabled={nextKey === null}
            onClick={() => nextKey && navigateToPlayer(nextKey)}
            data-testid="player-career-next"
            aria-label="Next player"
          >
            Next →
          </NavBtn>
        </NavRow>
      )}

      {!loading && (
        <PlayerRecordView key={playerId} player={player} team={teamDoc} record={record} />
      )}
    </PlayerCareerContainer>
  );
};

export default PlayerCareerPage;
