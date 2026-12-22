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

  return {
    standings: deriveStandings(completed, seasonTeamIds, rulesetVersion),
    pitcherRest: seasonTeamIds.flatMap((id) => {
      const lastGame = completed.findLast(
        (game) => game.homeSeasonTeamId === id || game.awaySeasonTeamId === id,
      );
      return (lastGame?.boxscore as SettledBoxscore | null | undefined)?.pitcherRest?.[id] ?? [];
    }),
    nextGameDay:
      games.find((game) => game.status !== "completed")?.gameDay ??
      (games.at(-1)?.gameDay ?? -1) + 1,
  };
}

/** Whether the season has no games left to play. */
export const isSeasonOver = (games: SeasonGameRecord[]): boolean =>
  games.every(({ status }) => status === "completed");

/**
 * The champion of a season that is over: the standings leader. `deriveStandings` breaks every
 * tie, so the answer is the same on every run. Null for a season without teams.
 */
export const pickChampion = (
  games: SeasonGameRecord[],
  seasonTeamIds: string[],
  rulesetVersion: number,
): string | null => deriveStandings(games, seasonTeamIds, rulesetVersion)[0]?.seasonTeamId ?? null;
