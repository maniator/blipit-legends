import { finalScoreOf } from "./finalScore";
import { HEAD_TO_HEAD_RULESET } from "./rulesetVersion";
import type { SeasonGameRecord, TeamStandingRow, TieBreak } from "./types";

interface Step {
  tieBreak: TieBreak;
  /** The teams of `tied` that this step puts first: one, or several that it can't separate. */
  best: (tied: TeamStandingRow[]) => TeamStandingRow[];
}

const withHighest = (
  tied: TeamStandingRow[],
  valueOf: (row: TeamStandingRow) => number,
): TeamStandingRow[] => {
  const highest = Math.max(...tied.map(valueOf));
  return tied.filter((row) => valueOf(row) === highest);
};

/** The share of games against the other tied teams that each one won, a draw being half a win. */
function winShares(tied: TeamStandingRow[], games: SeasonGameRecord[]): Map<string, number> {
  const records = new Map(tied.map(({ seasonTeamId }) => [seasonTeamId, { won: 0, played: 0 }]));
  for (const game of games) {
    const score = finalScoreOf(game);
    const home = records.get(game.homeSeasonTeamId);
    const away = records.get(game.awaySeasonTeamId);
    if (!score || !home || !away) continue;
    const homeWon = (Math.sign(score.homeScore - score.awayScore) + 1) / 2;
    home.won += homeWon;
    away.won += 1 - homeWon;
    home.played++;
    away.played++;
  }
  // Without a game between them, neither is ahead.
  return new Map(
    [...records].map(([id, { won, played }]) => [id, played === 0 ? 0.5 : won / played]),
  );
}

/** Older seasons keep the order that `localeCompare` gave them, which depends on the language. */
const byId =
  (rulesetVersion: number) =>
  ({ seasonTeamId: a }: TeamStandingRow, { seasonTeamId: b }: TeamStandingRow): number => {
    if (rulesetVersion < HEAD_TO_HEAD_RULESET) return a.localeCompare(b);
    return a < b ? -1 : 1;
  };

const stepsFor = (games: SeasonGameRecord[], rulesetVersion: number): Step[] => [
  ...(rulesetVersion >= HEAD_TO_HEAD_RULESET
    ? [
        {
          tieBreak: "head-to-head" as const,
          best: (tied: TeamStandingRow[]) => {
            const shares = winShares(tied, games);
            return withHighest(tied, ({ seasonTeamId }) => shares.get(seasonTeamId)!);
          },
        },
      ]
    : []),
  {
    tieBreak: "run-differential",
    best: (tied) => withHighest(tied, ({ runDifferential }) => runDifferential),
  },
  {
    // The ids are random and never change, so this is a coin that always lands the same way.
    tieBreak: "coin-flip",
    best: (tied) => [...tied].sort(byId(rulesetVersion)).slice(0, 1),
  },
];

/** The first of the tied teams. When a step leaves only some of them, those start over. */
function firstOf(tied: TeamStandingRow[], steps: Step[]): { row: TeamStandingRow; by: TieBreak } {
  for (const { tieBreak, best } of steps) {
    const left = best(tied);
    if (left.length === 1) return { row: left[0], by: tieBreak };
    if (left.length < tied.length) return firstOf(left, steps);
  }
  throw new Error("The last tie-break always leaves one team");
}

/**
 * Puts teams with the same record in order. All of them are compared together, the best one takes
 * the place, and the rest start again from the first step.
 */
export function rankTiedTeams(
  tied: TeamStandingRow[],
  games: SeasonGameRecord[],
  rulesetVersion: number,
): TeamStandingRow[] {
  const steps = stepsFor(games, rulesetVersion);
  const ranked: TeamStandingRow[] = [];
  let rest = tied;
  while (rest.length > 1) {
    const { row, by } = firstOf(rest, steps);
    // Older seasons keep the standings they always had.
    ranked.push(rulesetVersion >= HEAD_TO_HEAD_RULESET ? { ...row, wonTieBy: by } : row);
    rest = rest.filter((other) => other !== row);
  }
  return [...ranked, ...rest];
}
