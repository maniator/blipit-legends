import { finalSeriesOf, hasPlayoffs, type SeasonRules } from "./playoffs";
import { deriveStandings } from "./standings";
import type { SeasonGameRecord, SeasonPlayerStateRecord, TeamStandingRow } from "./types";

/** How rested one pitcher is once a game is over. */
export type PitcherRest = Pick<
  SeasonPlayerStateRecord,
  "id" | "pitcherDaysRest" | "pitcherAvailability" | "pitcherStartsThisSeason"
>;

/** What a finished game's boxscore also holds, so that the season can catch up from it. */
interface SettledBoxscore {
  /** Keyed by seasonTeamId. */
  pitcherRest?: Record<string, PitcherRest[]>;
}

export interface SeasonValues {
  standings: TeamStandingRow[];
  /** As the last finished game of each team left it. */
  pitcherRest: PitcherRest[];
  /**
   * How many days each team has off before its next game, by season team id. Only the playoffs
   * have such days: a team that sweeps its semifinal waits for the other one to end.
   */
  daysOff: Record<string, number>;
  /** The first day with a game left, or the day after the last one. */
  nextGameDay: number;
}

/**
 * What a season keeps while it is being played, worked out from its games alone.
 *
 * Every value is final ("9 wins") and not a step ("one more win"), so working it out twice
 * does no harm.
 */
export function deriveSeasonValues(
  seasonGames: SeasonGameRecord[],
  seasonTeamIds: string[],
  rulesetVersion: number,
): SeasonValues {
  const games = [...seasonGames].sort((a, b) => a.gameDay - b.gameDay);
  const completed = games.filter((game) => game.status === "completed");
  const isIn = (game: SeasonGameRecord, id: string) =>
    game.homeSeasonTeamId === id || game.awaySeasonTeamId === id;
  const daysOffOf = (id: string): number => {
    const last = completed.findLast((game) => isIn(game, id));
    const next = games.find((game) => game.status !== "completed" && isIn(game, id));
    return last && next ? Math.max(0, next.gameDay - last.gameDay - 1) : 0;
  };

  return {
    standings: deriveStandings(completed, seasonTeamIds, rulesetVersion),
    pitcherRest: seasonTeamIds.flatMap((id) => {
      const lastGame = completed.findLast((game) => isIn(game, id));
      return (lastGame?.boxscore as SettledBoxscore | null | undefined)?.pitcherRest?.[id] ?? [];
    }),
    daysOff: Object.fromEntries(seasonTeamIds.map((id) => [id, daysOffOf(id)])),
    nextGameDay:
      games.find((game) => game.status !== "completed")?.gameDay ??
      (games.at(-1)?.gameDay ?? -1) + 1,
  };
}

/** Whether the season has no games left to play, its playoffs included. */
export const isSeasonOver = (
  games: SeasonGameRecord[],
  rules: Pick<SeasonRules, "playoffFormat">,
): boolean =>
  hasPlayoffs(rules)
    ? finalSeriesOf(games, rules)?.winner != null
    : games.every(({ status }) => status === "completed");

/**
 * The champion of a season that is over: the winner of the final, or the standings leader in a
 * season without one. `deriveStandings` breaks every tie, so the answer is the same on every run.
 * Null for a season without teams, and for a final that nobody has won yet.
 */
export const pickChampion = (
  games: SeasonGameRecord[],
  seasonTeamIds: string[],
  rules: SeasonRules,
): string | null =>
  hasPlayoffs(rules)
    ? (finalSeriesOf(games, rules)?.winner ?? null)
    : (deriveStandings(games, seasonTeamIds, rules.rulesetVersion)[0]?.seasonTeamId ?? null);
