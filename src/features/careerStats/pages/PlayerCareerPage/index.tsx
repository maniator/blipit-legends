/**
 * PlayerCareerPage — /stats/:teamId/players/:playerId
 *
 * Route shell: delegates data-loading to `usePlayerCareerData` and
 * renders layout + the stats tabs.
 */
import * as React from "react";

import { BackBtn, PageHeader } from "@shared/components/PageLayout/styles";
import ShirtNumber from "@shared/components/ShirtNumber";
import { useNavigate, useParams } from "react-router";

import PlayerStatsTabs from "./PlayerStatsTabs";
import { NavBtn, NavRow, PlayerCareerContainer, PlayerName, PlayerRoleLabel } from "./styles";
import { usePlayerCareerData } from "./usePlayerCareerData";

const PlayerCareerPage: React.FunctionComponent = () => {
  const navigate = useNavigate();
  const { teamId, playerId } = useParams<{ teamId?: string; playerId?: string }>();

  const {
    loading,
    battingRows,
    pitchingRows,
    playerName,
    shirtNumber,
    roleLabel,
    rosterPlayerKeys,
    rosterRole,
    prevKey,
    nextKey,
    navigateToPlayer,
  } = usePlayerCareerData(playerId);

  return (
    <PlayerCareerContainer data-testid="player-career-page">
      <PageHeader>
        <BackBtn
          type="button"
          onClick={() => navigate(teamId ? `/stats/${encodeURIComponent(teamId)}` : "/stats")}
          aria-label="Go back"
        >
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
        <>
          <PlayerName>
            <ShirtNumber value={shirtNumber} />
            {playerName}
          </PlayerName>
          {roleLabel && <PlayerRoleLabel>{roleLabel}</PlayerRoleLabel>}
        </>
      )}

      <PlayerStatsTabs
        loading={loading}
        battingRows={battingRows}
        pitchingRows={pitchingRows}
        rosterRole={rosterRole}
      />
    </PlayerCareerContainer>
  );
};

export default PlayerCareerPage;
