import { fnv1a } from "@storage/hash";

import { type Crew, UMPIRE_CREWS } from "./pool";
import type { GameUmpires } from "./types";

/** The schedule facts that decide a season game's crew. */
export interface ScheduledSeriesGame {
  seriesId: string;
  gameDay: number;
}

/**
 * Hashes instead of calling `random()`, which would shift every later play of a seeded game.
 * Scales the whole hash rather than using `%`: the low bits of FNV-1a are too regular, and
 * half the umpires would never work the plate.
 */
const hashToIndex = (key: string, size: number): number =>
  Math.floor((parseInt(fnv1a(key), 16) / 2 ** 32) * size);

/**
 * Seats a crew for the given turn. Crews rotate as in the majors: whoever works
 * first base today has the plate next, and today's plate umpire moves to third.
 */
const seatCrew = (crew: Crew, turn: number): GameUmpires => ({
  plate: crew[turn % 4],
  first: crew[(turn + 1) % 4],
  second: crew[(turn + 2) % 4],
  third: crew[(turn + 3) % 4],
});

/** Umpires for a stand-alone game. The same seed always brings back the same four. */
export const umpiresForSeed = (seed: string): GameUmpires => {
  const pick = hashToIndex(`${seed}:umpires`, UMPIRE_CREWS.length * 4);
  return seatCrew(UMPIRE_CREWS[Math.floor(pick / 4)], pick % 4);
};

/** Deterministic season-specific crew order, so every season doesn't open with the same crews. */
const crewOrderForSeason = (seasonId: string): Crew[] =>
  UMPIRE_CREWS.map((crew, i) => ({ crew, key: fnv1a(`${seasonId}:umpire-crew:${i}`) }))
    .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
    .map(({ crew }) => crew);

/**
 * Umpires for a season game. A crew stays with a series and rotates each day.
 *
 * Each round of series takes the next block of crews in the season's order. Crews are
 * therefore never double-booked while a round has at most as many series as there are
 * crews, and never work back-to-back rounds while it has at most half as many.
 *
 * @param game - The game to staff; must be part of `schedule`.
 * @param schedule - Every game of the season, in any order.
 */
export const umpiresForSeasonGame = (
  seasonId: string,
  game: ScheduledSeriesGame,
  schedule: readonly ScheduledSeriesGame[],
): GameUmpires => {
  const firstDayBySeries = new Map<string, number>([[game.seriesId, game.gameDay]]);
  for (const { seriesId, gameDay } of schedule) {
    firstDayBySeries.set(seriesId, Math.min(gameDay, firstDayBySeries.get(seriesId) ?? gameDay));
  }
  const seriesInOrder = [...firstDayBySeries]
    .sort(([idA, dayA], [idB, dayB]) => dayA - dayB || (idA < idB ? -1 : 1))
    .map(([seriesId]) => seriesId);
  const crews = crewOrderForSeason(seasonId);
  return seatCrew(crews[seriesInOrder.indexOf(game.seriesId) % crews.length], game.gameDay);
};
