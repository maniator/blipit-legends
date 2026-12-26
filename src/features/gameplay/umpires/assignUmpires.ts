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

interface SeasonCrew {
  crew: Crew;
  /**
   * Who has the plate in the crew's first game. It varies by season: a crew's games don't
   * divide evenly by four, so a fixed start would always give the same two the extra turns.
   */
  firstTurn: number;
}

/**
 * Deterministic season-specific crew order, so every season doesn't open with the same crews.
 * The crew number leads the key because FNV-1a barely mixes the last characters: at the end,
 * two crews would open half of all seasons.
 */
const crewsForSeason = (seasonKey: string): SeasonCrew[] =>
  UMPIRE_CREWS.map((crew, i) => ({
    crew,
    firstTurn: hashToIndex(`${i}:umpire-turn:${seasonKey}`, 4),
    key: fnv1a(`${i}:umpire-crew:${seasonKey}`),
  })).sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));

interface SeasonGameUmpiresOptions {
  /** What decides the crews of the season: `seasonKeyOf` in packages/league. */
  seasonKey: string;
  /** The game to staff; must be part of `schedule`. */
  game: ScheduledSeriesGame;
  /** Every game of the season, in any order. */
  schedule: readonly ScheduledSeriesGame[];
}

/**
 * Umpires for a season game. A crew stays with a series and rotates each game it works.
 *
 * Each round of series takes the next block of crews in the season's order. Crews are
 * therefore never double-booked while a round has at most as many series as there are
 * crews, and never work back-to-back rounds while it has at most half as many.
 */
export const umpiresForSeasonGame = ({
  seasonKey,
  game,
  schedule,
}: SeasonGameUmpiresOptions): GameUmpires => {
  const daysBySeries = new Map<string, number[]>();
  for (const { seriesId, gameDay } of schedule) {
    daysBySeries.set(seriesId, [...(daysBySeries.get(seriesId) ?? []), gameDay]);
  }
  const series = [...daysBySeries]
    .map(([seriesId, days]) => ({ seriesId, days, firstDay: Math.min(...days) }))
    .sort((a, b) => a.firstDay - b.firstDay || (a.seriesId < b.seriesId ? -1 : 1));

  const crews = crewsForSeason(seasonKey);
  const seriesIndex = Math.max(
    series.findIndex(({ seriesId }) => seriesId === game.seriesId),
    0,
  );
  const crewIndex = seriesIndex % crews.length;
  // Count the crew's own games, not calendar days. A crew returns at regular intervals, so
  // counting days would keep some of its members off the plate all season.
  const gamesAlreadyWorked = series
    .filter((_, i) => i <= seriesIndex && i % crews.length === crewIndex)
    .flatMap(({ days }) => days)
    .filter((day) => day < game.gameDay).length;
  const { crew, firstTurn } = crews[crewIndex];
  return seatCrew(crew, firstTurn + gamesAlreadyWorked);
};
