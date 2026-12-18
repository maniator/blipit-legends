import * as React from "react";

import CareerStatsBattingTable from "@feat/careerStats/components/CareerStatsBattingTable";
import CareerStatsPitchingTable from "@feat/careerStats/components/CareerStatsPitchingTable";
import CareerStatsSummaryPanel from "@feat/careerStats/components/CareerStatsSummaryPanel";
import type { CareerStatsTab } from "@feat/careerStats/hooks/careerStatsShared";
import { useCareerStatsData } from "@feat/careerStats/hooks/useCareerStatsData";
import { useCareerStatsSorting } from "@feat/careerStats/hooks/useCareerStatsSorting";
import { resolveTeamLabel } from "@feat/customTeams/adapters/customTeamAdapter";
import { BackBtn, PageHeader } from "@shared/components/PageLayout/styles";
import { useNavigate } from "react-router";

import {
  CareerContainer,
  EmptyState,
  PageTitle,
  TabBar,
  TabBtn,
  TeamEditorLinkBtn,
  TeamSelect,
  TeamSelectLabel,
  TeamSelectorRow,
} from "./styles";

const CareerStatsPage: React.FunctionComponent = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = React.useState<CareerStatsTab>("batting");

  const {
    avgLeader,
    battingRows,
    customTeams,
    dataLoading,
    eraLeader,
    hasCompletedGames,
    hrLeader,
    isEmpty,
    noTeams,
    pitchingRows,
    rbiLeader,
    savesLeader,
    selectableTeamIds,
    selectedCustomTeam,
    selectedTeamId,
    strikeoutsLeader,
    teamSummary,
  } = useCareerStatsData();

  const {
    battingSort,
    handleBattingThClick,
    handleBattingThKeyDown,
    handlePitchingThClick,
    handlePitchingThKeyDown,
    pitchingSort,
    sortedBattingRows,
    sortedPitchingRows,
  } = useCareerStatsSorting(battingRows, pitchingRows);

  const openPlayerCareer = React.useCallback(
    (playerId: string) => {
      navigate(
        `/stats/${encodeURIComponent(selectedTeamId)}/players/${encodeURIComponent(playerId)}`,
      );
    },
    [navigate, selectedTeamId],
  );

  return (
    <CareerContainer data-testid="career-stats-page">
      <PageHeader>
        <BackBtn type="button" onClick={() => navigate("/")} aria-label="Go back to home">
          ← Back
        </BackBtn>
      </PageHeader>

      <PageTitle>📊 Career Stats</PageTitle>

      {noTeams ? (
        <EmptyState data-testid="career-stats-no-teams">
          No teams yet. Create a team and play a completed game to see career stats.
        </EmptyState>
      ) : (
        <>
          <TeamSelectorRow>
            <TeamSelectLabel htmlFor="career-stats-team-select">Team:</TeamSelectLabel>
            <TeamSelect
              id="career-stats-team-select"
              data-testid="career-stats-team-select"
              value={selectedTeamId}
              onChange={(event) => navigate(`/stats/${encodeURIComponent(event.target.value)}`)}
            >
              {selectableTeamIds.map((id) => (
                <option key={id} value={id}>
                  {resolveTeamLabel(id, customTeams)}
                </option>
              ))}
            </TeamSelect>
            {selectedCustomTeam && (
              <TeamEditorLinkBtn
                type="button"
                data-testid="career-stats-edit-team-button"
                onClick={() => navigate(`/teams/${selectedCustomTeam.id}/edit`)}
              >
                Edit This Team
              </TeamEditorLinkBtn>
            )}
          </TeamSelectorRow>

          <CareerStatsSummaryPanel
            avgLeader={avgLeader}
            dataLoading={dataLoading}
            eraLeader={eraLeader}
            hrLeader={hrLeader}
            onOpenPlayer={openPlayerCareer}
            rbiLeader={rbiLeader}
            savesLeader={savesLeader}
            strikeoutsLeader={strikeoutsLeader}
            teamSummary={teamSummary}
          />

          <TabBar role="group" aria-label="Team statistics">
            <TabBtn
              type="button"
              $active={activeTab === "batting"}
              aria-pressed={activeTab === "batting"}
              onClick={() => setActiveTab("batting")}
              data-testid="career-stats-batting-tab"
            >
              Batting
            </TabBtn>
            <TabBtn
              type="button"
              $active={activeTab === "pitching"}
              aria-pressed={activeTab === "pitching"}
              onClick={() => setActiveTab("pitching")}
              data-testid="career-stats-pitching-tab"
            >
              Pitching
            </TabBtn>
          </TabBar>

          {isEmpty && !hasCompletedGames && (
            <EmptyState data-testid="career-stats-empty-no-games">
              No completed games yet for this team.
            </EmptyState>
          )}

          {isEmpty && hasCompletedGames && (
            <EmptyState data-testid="career-stats-empty-headless-only">
              Player stats are not available for simulated season games. Play or watch a game
              directly to see batting and pitching stats.
            </EmptyState>
          )}

          {!isEmpty && activeTab === "batting" && sortedBattingRows.length > 0 && (
            <CareerStatsBattingTable
              rows={sortedBattingRows}
              sort={battingSort}
              onHeaderClick={handleBattingThClick}
              onHeaderKeyDown={handleBattingThKeyDown}
              onPlayerSelect={openPlayerCareer}
            />
          )}

          {!isEmpty && activeTab === "pitching" && sortedPitchingRows.length > 0 && (
            <CareerStatsPitchingTable
              rows={sortedPitchingRows}
              sort={pitchingSort}
              onHeaderClick={handlePitchingThClick}
              onHeaderKeyDown={handlePitchingThKeyDown}
              onPlayerSelect={openPlayerCareer}
            />
          )}
        </>
      )}
    </CareerContainer>
  );
};

export default CareerStatsPage;
