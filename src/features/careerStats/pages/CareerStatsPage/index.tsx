import * as React from "react";

import {
  LONGEST_SEASON,
  seasonLeaders,
  totalBattingByPlayer,
  totalPitchingByPlayer,
} from "@blipit/league";
import CareerStatsBattingTable from "@feat/careerStats/components/CareerStatsBattingTable";
import CareerStatsPitchingTable from "@feat/careerStats/components/CareerStatsPitchingTable";
import CareerStatsSummaryPanel from "@feat/careerStats/components/CareerStatsSummaryPanel";
import GamesPicker from "@feat/careerStats/components/GamesPicker";
import SeasonTable from "@feat/careerStats/components/SeasonTable";
import type { CareerStatsTab } from "@feat/careerStats/hooks/careerStatsShared";
import { useCareerStatsData } from "@feat/careerStats/hooks/useCareerStatsData";
import { useCareerStatsSorting } from "@feat/careerStats/hooks/useCareerStatsSorting";
import { useGameChoice } from "@feat/careerStats/hooks/useGameChoice";
import type { PlayerCareerLocationState } from "@feat/careerStats/pages/PlayerCareerPage";
import { ALL_GAMES, hasChoice, recordOf } from "@feat/careerStats/utils/gameChoices";
import { resolveTeamLabel } from "@feat/customTeams/adapters/customTeamAdapter";
import TeamLogo from "@feat/teamLogos/components/TeamLogo";
import NoGamesYet from "@shared/components/EmptyState";
import Icon from "@shared/components/Icon";
import { BackBtn, PageHeader } from "@shared/components/PageLayout/styles";
import { NO_SHIRT_NUMBERS, teamShirtNumbers } from "@shared/utils/teamShirtNumbers";
import { useLocation, useNavigate } from "react-router";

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
  const { search } = useLocation();
  const [activeTab, setActiveTab] = React.useState<CareerStatsTab>("batting");

  const {
    batting,
    customTeams,
    dataLoading,
    noTeams,
    parts,
    pitching,
    selectTeam,
    selectableTeamIds,
    selectedCustomTeam,
    selectedTeamId,
  } = useCareerStatsData();
  const { chosen, choose } = useGameChoice(parts, ALL_GAMES);

  // Tiles, leaders and tables are all worked out from the lines of the picked games.
  const { battingRows, pitchingRows, leaders, summary, gamesWithoutStats } = React.useMemo(() => {
    const ids = new Set(chosen.games.map(({ id }) => id));
    const isChosen = ({ gameId }: { gameId: string }) => ids.has(gameId);
    const battingLines = batting.filter(isChosen);
    const pitchingLines = pitching.filter(isChosen);
    const recorded = new Set([...battingLines, ...pitchingLines].map(({ gameId }) => gameId));
    return {
      battingRows: totalBattingByPlayer(battingLines),
      pitchingRows: totalPitchingByPlayer(pitchingLines),
      leaders: seasonLeaders(battingLines, pitchingLines, LONGEST_SEASON),
      summary: recordOf(chosen.games),
      gamesWithoutStats: chosen.games.filter(({ id, isForfeit }) => !isForfeit && !recorded.has(id))
        .length,
    };
  }, [chosen, batting, pitching]);
  const isEmpty = battingRows.length === 0 && pitchingRows.length === 0;

  const isBeforeFirstGame = isEmpty && chosen.games.length === 0;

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

  const shirtNumbers = React.useMemo(
    () => (selectedCustomTeam ? teamShirtNumbers(selectedCustomTeam) : NO_SHIRT_NUMBERS),
    [selectedCustomTeam],
  );

  const openPlayerCareer = React.useCallback(
    (playerId: string) => {
      navigate(
        `/stats/${encodeURIComponent(selectedTeamId)}/players/${encodeURIComponent(playerId)}${search}`,
        { state: { isFromTeam: true } satisfies PlayerCareerLocationState },
      );
    },
    [navigate, selectedTeamId, search],
  );

  return (
    <CareerContainer data-testid="career-stats-page">
      <PageHeader>
        <BackBtn type="button" onClick={() => navigate("/")} aria-label="Go back to home">
          ← Back
        </BackBtn>
      </PageHeader>

      <PageTitle>
        <Icon name="stats" /> Career Stats
      </PageTitle>

      {noTeams ? (
        <EmptyState data-testid="career-stats-no-teams">
          No teams yet. Create a team and play a completed game to see career stats.
        </EmptyState>
      ) : (
        <>
          <TeamSelectorRow>
            <TeamLogo team={selectedCustomTeam} size={40} />
            <TeamSelectLabel htmlFor="career-stats-team-select">Team:</TeamSelectLabel>
            <TeamSelect
              id="career-stats-team-select"
              data-testid="career-stats-team-select"
              value={selectedTeamId}
              onChange={(event) => selectTeam(event.target.value)}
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

          {dataLoading ? (
            <EmptyState role="status">Loading stats…</EmptyState>
          ) : isBeforeFirstGame ? (
            <NoGamesYet
              title="No finished games yet"
              body="Records, leaders and player stats appear here once this team finishes a game."
              actionLabel="Play a game"
              onAction={() => navigate("/exhibition/new")}
              data-testid="career-stats-empty-no-games"
            />
          ) : (
            <>
              {hasChoice(parts) && (
                <>
                  <SeasonTable
                    key={selectedTeamId}
                    parts={parts}
                    chosen={chosen}
                    onChoose={choose}
                  />
                  <GamesPicker parts={parts} chosen={chosen} onChoose={choose} />
                </>
              )}
              <CareerStatsSummaryPanel
                gamesName={chosen.fullName}
                summary={summary}
                leaders={leaders}
                gamesWithoutStats={gamesWithoutStats}
                onOpenPlayer={openPlayerCareer}
              />

              <TabBar role="group" aria-label="Batting or pitching">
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

              {isEmpty && chosen.games.length > 0 && (
                <EmptyState data-testid="career-stats-empty-headless-only">
                  {chosen.games.every(({ isForfeit }) => isForfeit)
                    ? "Nobody played in these games: they were forfeits."
                    : "These games have no player stats. Every new game, played or simulated, adds them."}
                </EmptyState>
              )}

              {!isEmpty && activeTab === "batting" && sortedBattingRows.length > 0 && (
                <CareerStatsBattingTable
                  rows={sortedBattingRows}
                  sort={battingSort}
                  onHeaderClick={handleBattingThClick}
                  onHeaderKeyDown={handleBattingThKeyDown}
                  onPlayerSelect={openPlayerCareer}
                  shirtNumbers={shirtNumbers}
                />
              )}

              {!isEmpty && activeTab === "pitching" && sortedPitchingRows.length > 0 && (
                <CareerStatsPitchingTable
                  rows={sortedPitchingRows}
                  sort={pitchingSort}
                  onHeaderClick={handlePitchingThClick}
                  onHeaderKeyDown={handlePitchingThKeyDown}
                  onPlayerSelect={openPlayerCareer}
                  shirtNumbers={shirtNumbers}
                />
              )}
            </>
          )}
        </>
      )}
    </CareerContainer>
  );
};

export default CareerStatsPage;
