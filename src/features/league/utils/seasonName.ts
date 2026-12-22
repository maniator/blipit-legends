/** Fits the season page's title and the home screen's "continue" button on a phone. */
export const SEASON_NAME_MAX_LENGTH = 40;

export const DEFAULT_SEASON_NAME = "New Season";
/** For a season in which every team is generated. */
export const QUICK_START_SEASON_NAME = "Quick Start Season";

/** The name to store: what the player typed, or `fallback` when that is empty. */
export const seasonNameOr = (typed: string | undefined, fallback: string): string =>
  typed?.trim() || fallback;
