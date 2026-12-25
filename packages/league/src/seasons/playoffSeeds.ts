/**
 * The seeds of the playoff games. All of them are drawn when the season is created, one for every
 * game that any series could need, and kept in its `featureFlags`. Drawing them any later would let
 * two copies of a saved season play different playoffs.
 *
 * Nobody knows yet who plays there or how long a series takes, so a seed belongs to a place in the
 * playoffs, such as the third game of the final, and not to two teams. The ones for games that turn
 * out not to be needed are never used.
 */
import type { PlayoffGame } from "./playoffGames";
import type { SeasonRecord } from "./types";

/** By round and number, such as `final:3`. The season's ID isn't in it, so a copy keeps them. */
export type PlayoffSeeds = Record<string, string>;

export const playoffSeedKey = ({ round, number }: PlayoffGame): string => `${round}:${number}`;

/** The seeds drawn for a season, or null in one without playoffs or from before 2026-12-25. */
export function playoffSeedsOf({
  featureFlags,
}: Pick<SeasonRecord, "featureFlags">): PlayoffSeeds | null {
  const seeds = featureFlags?.playoffSeeds;
  return seeds && typeof seeds === "object" ? (seeds as PlayoffSeeds) : null;
}
