/**
 * Everything random about a season follows from one seed, its `masterSeed`. Nothing is counted and
 * nothing is drawn later: a game's seed is a hash of that seed and of the game's place in the
 * season. So the same seed and teams give the same season, its playoffs included, and adding,
 * leaving out or reordering games changes no other game.
 *
 * Seasons from before REPEATABLE_SEASON_RULESET go on by their random ID instead.
 */
import { fnv1a, seededRandom, shuffle } from "../base";
import type { PlayoffGame } from "./playoffGames";
import { REPEATABLE_SEASON_RULESET } from "./rulesetVersion";
import type { SeasonRecord } from "./types";

/** Where a game of the regular season is in the schedule. All of it is counted from 0. */
export interface ScheduledPlace {
  league: number;
  /** The round it was scheduled for, not the day it is played on. */
  round: number;
  /** Which of the series of that round. */
  matchup: number;
  gameInSeries: number;
}

/**
 * The place goes first. Each step of the hash can be undone, so two places whose own hashes differ
 * keep different seeds, whatever the master seed is.
 */
const seedAt = (place: string, masterSeed: string): string =>
  parseInt(fnv1a(`${place}:${masterSeed}`), 16).toString(36);

export const scheduledGameSeed = (
  { league, round, matchup, gameInSeries }: ScheduledPlace,
  masterSeed: string,
): string => seedAt(`regular:${league}:${round}:${matchup}:${gameInSeries}`, masterSeed);

export const playoffGameSeed = ({ round, number }: PlayoffGame, masterSeed: string): string =>
  seedAt(`playoffs:${round}:${number}`, masterSeed);

/** What the other chance of a season, such as its umpires, is worked out from. */
export const seasonKeyOf = ({
  id,
  masterSeed,
  rulesetVersion,
}: Pick<SeasonRecord, "id" | "masterSeed" | "rulesetVersion">): string =>
  rulesetVersion >= REPEATABLE_SEASON_RULESET ? masterSeed : id;

/**
 * Hands out the new IDs of a season's teams, in the order of the teams. The last tie-break goes by
 * those IDs, so they are given out in an order that the seed draws: the coin then falls the same
 * way in every season with this seed and these teams.
 */
export function dealSeasonTeamIds(newIds: string[], masterSeed: string): string[] {
  const inOrder = [...newIds].sort((a, b) => (a < b ? -1 : 1));
  return shuffle(seededRandom(parseInt(fnv1a(`ties:${masterSeed}`), 16)), inOrder);
}
