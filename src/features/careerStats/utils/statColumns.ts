import type { TeamCareerBattingStatsRow, TeamCareerPitchingStatsRow } from "@blipit/league";
import {
  formatAVG,
  formatERA,
  formatOutsAsIP,
  formatWHIP,
} from "@feat/careerStats/hooks/careerStatsShared";

export interface StatColumn<Totals> {
  short: string;
  name: string;
  /** Doesn't fit on a phone's player card, which lists it below the table. */
  isExtra?: boolean;
  value: (totals: Totals) => string | number;
}

/** Wins and losses are only known of some games, so they can be missing. */
export type PitchingTotals = TeamCareerPitchingStatsRow & { decisions?: string };

const GAMES = { short: "G", name: "Games" };

export const BATTING_COLUMNS: StatColumn<TeamCareerBattingStatsRow>[] = [
  { ...GAMES, value: (t) => t.gamesPlayed },
  { short: "AB", name: "At-bats", value: (t) => t.atBats },
  { short: "H", name: "Hits", value: (t) => t.hits },
  { short: "2B", name: "Doubles", isExtra: true, value: (t) => t.doubles },
  { short: "3B", name: "Triples", isExtra: true, value: (t) => t.triples },
  { short: "HR", name: "Home runs", value: (t) => t.homers },
  { short: "RBI", name: "Runs batted in", value: (t) => t.rbi },
  { short: "BB", name: "Walks", isExtra: true, value: (t) => t.walks },
  { short: "K", name: "Strikeouts", isExtra: true, value: (t) => t.strikeouts },
  {
    short: "AVG",
    name: "Batting average",
    value: (t) => (t.atBats === 0 ? "—" : formatAVG(t.hits, t.atBats)),
  },
];

export const PITCHING_COLUMNS: StatColumn<PitchingTotals>[] = [
  { ...GAMES, value: (t) => t.gamesPlayed },
  { short: "W-L", name: "Wins and losses", value: (t) => t.decisions ?? "—" },
  { short: "IP", name: "Innings pitched", value: (t) => formatOutsAsIP(t.outsPitched) },
  { short: "H", name: "Hits allowed", isExtra: true, value: (t) => t.hitsAllowed },
  { short: "R", name: "Runs allowed", isExtra: true, value: (t) => t.runsAllowed },
  { short: "ER", name: "Earned runs", isExtra: true, value: (t) => t.earnedRuns },
  { short: "HR", name: "Home runs allowed", isExtra: true, value: (t) => t.homersAllowed },
  { short: "BB", name: "Walks", isExtra: true, value: (t) => t.walksAllowed },
  { short: "K", name: "Strikeouts", value: (t) => t.strikeoutsRecorded },
  { short: "SV", name: "Saves", value: (t) => t.saves },
  { short: "HLD", name: "Holds", isExtra: true, value: (t) => t.holds },
  { short: "BS", name: "Blown saves", isExtra: true, value: (t) => t.blownSaves },
  {
    short: "ERA",
    name: "Earned run average",
    value: (t) => formatERA(t.earnedRuns, t.outsPitched),
  },
  {
    short: "WHIP",
    name: "Walks and hits per inning",
    isExtra: true,
    value: (t) => formatWHIP(t.walksAllowed, t.hitsAllowed, t.outsPitched),
  },
];
