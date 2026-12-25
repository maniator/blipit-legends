import type { SeasonRecord } from "./types";

/** A size of season that a player can start. */
export interface SeasonFormat {
  preset: SeasonRecord["preset"];
  seasonLength: SeasonRecord["seasonLength"];
  teams: number;
  gamesPerTeam: number;
  /** Games in a row against the same team. */
  seriesLength: number;
  /** Two leagues of two divisions, each with a schedule of its own. */
  hasDivisions?: true;
}

/**
 * Without divisions every pair of teams meets equally often, so gamesPerTeam is a multiple of
 * (teams - 1) × seriesLength. With divisions, gamesPerTeam follows from `divisionRounds`.
 */
export const SEASON_FORMATS: readonly SeasonFormat[] = [
  { preset: "mini", seasonLength: "sprint", teams: 8, gamesPerTeam: 14, seriesLength: 2 },
  { preset: "mini", seasonLength: "standard", teams: 8, gamesPerTeam: 28, seriesLength: 2 },
  { preset: "mini", seasonLength: "marathon", teams: 8, gamesPerTeam: 42, seriesLength: 3 },
  {
    preset: "standard",
    seasonLength: "standard",
    teams: 16,
    gamesPerTeam: 60,
    seriesLength: 3,
    hasDivisions: true,
  },
];

/** Undefined for a combination that can't be started, such as one from a newer version. */
export const findSeasonFormat = (
  preset: SeasonRecord["preset"],
  seasonLength: SeasonRecord["seasonLength"],
): SeasonFormat | undefined =>
  SEASON_FORMATS.find((format) => format.preset === preset && format.seasonLength === seasonLength);

/** Every team plays every day, so a season has as many days as a team has games. */
export const getTotalGameDays = (
  preset: SeasonRecord["preset"],
  seasonLength: SeasonRecord["seasonLength"],
): number => (findSeasonFormat(preset, seasonLength) ?? SEASON_FORMATS[0]).gamesPerTeam;
