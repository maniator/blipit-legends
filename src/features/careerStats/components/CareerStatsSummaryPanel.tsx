import * as React from "react";

import { LONGEST_SEASON, type SeasonLeader, type SeasonLeaderKind } from "@blipit/league";
import { formatRPG, formatWinPct } from "@feat/careerStats/hooks/careerStatsShared";
import {
  GamesStatus,
  LeaderCard,
  LeaderCardPlaceholder,
  LeaderCardsRow,
  LeaderName,
  LeaderPlaceholderText,
  LeadersGroupLabel,
  LeaderStatLabel,
  LeaderValue,
  SummaryCell,
  SummaryCellLabel,
  SummaryCellValue,
  SummaryGrid,
  SummaryHeading,
  TeamSummarySection,
} from "@feat/careerStats/pages/CareerStatsPage/styles";
import { winsAndLosses } from "@feat/careerStats/utils/gameChoices";

import type { TeamCareerSummary } from "@storage/types";

type Props = {
  /** Which games the numbers are of. */
  gamesName: string;
  summary: TeamCareerSummary;
  leaders: SeasonLeader[];
  /** Games that count in the record but whose player stats were never saved. */
  gamesWithoutStats: number;
  onOpenPlayer: (playerId: string) => void;
};

interface LeaderSlot {
  kind: SeasonLeaderKind;
  label: string;
  testId: string;
  format?: (value: number) => string;
}

const BATTING: LeaderSlot[] = [
  { kind: "hr", label: "Home runs", testId: "hr-leader-card" },
  { kind: "avg", label: "Average", testId: "avg-leader-card", format: formatWinPct },
  { kind: "rbi", label: "RBI", testId: "rbi-leader-card" },
];
const PITCHING: LeaderSlot[] = [
  { kind: "era", label: "ERA", testId: "era-leader-card", format: formatRPG },
  { kind: "saves", label: "Saves", testId: "saves-leader-card" },
  { kind: "strikeouts", label: "Strikeouts", testId: "k-leader-card" },
];

const signed = (value: number): string => (value > 0 ? `+${value}` : `${value}`);

const CareerStatsSummaryPanel: React.FunctionComponent<Props> = ({
  gamesName,
  summary,
  leaders,
  gamesWithoutStats,
  onOpenPlayer,
}) => {
  const { gamesPlayed, runsScored, runsAllowed, runDiff, streak } = summary;
  const tiles: [label: string, testId: string, value: string | number][] = [
    ["W-L", "summary-wl", winsAndLosses(summary)],
    ["WIN%", "summary-winpct", formatWinPct(summary.winPct)],
    ["DIFF", "summary-diff", signed(runDiff)],
    ["RS", "summary-rs", runsScored],
    ["RA", "summary-ra", runsAllowed],
    ["STREAK", "summary-streak", streak],
    ["RS/G", "summary-rspg", formatRPG(summary.rsPerGame)],
    ["RA/G", "summary-rapg", formatRPG(summary.raPerGame)],
    ["LAST 10", "summary-last10", winsAndLosses(summary.last10)],
  ];

  const leaderOf = ({ kind, label, testId, format = String }: LeaderSlot) => {
    const leader = leaders.find((candidate) => candidate.kind === kind);
    return leader ? (
      <LeaderCard
        key={kind}
        type="button"
        data-testid={testId}
        onClick={() => onOpenPlayer(leader.playerId)}
      >
        <LeaderStatLabel>{label}</LeaderStatLabel>
        <LeaderValue>{format(leader.value)}</LeaderValue>
        <LeaderName>{leader.name}</LeaderName>
      </LeaderCard>
    ) : (
      <LeaderCardPlaceholder key={kind}>
        <LeaderPlaceholderText>{label}: none yet</LeaderPlaceholderText>
      </LeaderCardPlaceholder>
    );
  };

  return (
    <TeamSummarySection data-testid="team-summary-section">
      <SummaryHeading>Team Summary</SummaryHeading>
      <GamesStatus role="status">
        {gamesName}: <span data-testid="summary-gp">{gamesPlayed}</span>{" "}
        {gamesPlayed === 1 ? "game" : "games"}
        {gamesWithoutStats > 0 &&
          `, ${gamesWithoutStats} of them without player stats, which older games didn't save`}
      </GamesStatus>
      <SummaryGrid data-testid="team-summary-grid">
        {tiles.map(([label, testId, value]) => (
          <SummaryCell key={testId}>
            <SummaryCellLabel>{label}</SummaryCellLabel>
            <SummaryCellValue data-testid={testId}>{value}</SummaryCellValue>
          </SummaryCell>
        ))}
      </SummaryGrid>

      <LeadersGroupLabel>Batting Leaders</LeadersGroupLabel>
      <LeaderCardsRow data-testid="batting-leaders-row">{BATTING.map(leaderOf)}</LeaderCardsRow>

      <LeadersGroupLabel>Pitching Leaders</LeadersGroupLabel>
      <LeaderCardsRow data-testid="pitching-leaders-row">{PITCHING.map(leaderOf)}</LeaderCardsRow>
      <LeaderPlaceholderText>
        To lead in average, a player needs 3.1 trips to the plate for each team game. For ERA, it is
        one inning. No more than {LONGEST_SEASON} team games are asked for.
      </LeaderPlaceholderText>
    </TeamSummarySection>
  );
};

export default CareerStatsSummaryPanel;
