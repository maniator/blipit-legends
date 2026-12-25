import { playoffGameOf, type PlayoffRound } from "./playoffGames";
import { type PlayoffSeries, playoffSeriesOf, type SeasonRules } from "./playoffs";
import type { SeasonGameRecord } from "./types";

/** How a playoff series stands as one of its games begins, for those who show and call the game. */
export interface SeriesStakes {
  bestOf: PlayoffSeries["bestOf"];
  /** Games won before this one, away and home. */
  wins: [number, number];
  /** What the winner of the series reaches, or null when it is the title itself. */
  next: "final" | "league_final" | null;
}

const nextOf = (round: PlayoffRound): SeriesStakes["next"] => {
  if (round === "final") return null;
  return /^(east|west)-semi/.test(round) ? "league_final" : "final";
};

/** Null for a game of the regular season. */
export const seriesStakesOf = (
  game: SeasonGameRecord,
  schedule: SeasonGameRecord[],
  rules: Pick<SeasonRules, "playoffFormat">,
): SeriesStakes | null => {
  const place = playoffGameOf(game);
  if (!place) return null;
  // Only what came before: a game that is played again must not count itself.
  const before = schedule.filter((other) => {
    const played = playoffGameOf(other);
    return played?.round !== place.round || played.number < place.number;
  });
  const series = playoffSeriesOf([...before, { ...game, status: "scheduled" }], rules).find(
    ({ round }) => round === place.round,
  );
  if (!series) return null;
  return {
    bestOf: series.bestOf,
    wins: [series.wins[game.awaySeasonTeamId] ?? 0, series.wins[game.homeSeasonTeamId] ?? 0],
    next: nextOf(place.round),
  };
};

/** What a side has won if it takes this game: the title, the series, or just the game. */
export const wonWith = (
  stakes: SeriesStakes | null | undefined,
  side: 0 | 1,
): "title" | "series" | "game" => {
  if (!stakes || stakes.wins[side] + 1 < (stakes.bestOf + 1) / 2) return "game";
  return stakes.next === null ? "title" : "series";
};
