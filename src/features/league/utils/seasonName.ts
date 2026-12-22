/** Fits the season page's title and the home screen's "continue" button on a phone. */
export const SEASON_NAME_MAX_LENGTH = 40;

export const DEFAULT_SEASON_NAME = "New Season";
/** For a season in which every team is generated. */
export const QUICK_START_SEASON_NAME = "Quick Start Season";

/** The name to store: what the player typed, or `fallback` when that is empty. */
export const seasonNameOr = (typed: string | undefined, fallback: string): string =>
  typed?.trim() || fallback;

/**
 * What to call season `number` of a league, given what the season before it is called:
 * "Coast League" is followed by "Coast League · Season 2", "New Season" by "New Season 2".
 */
export function nextSeasonName(previousName: string, number: number): string {
  // Only the number that the last season should have: "Summer Season 98" is a name of its own.
  const previousNumber = new RegExp(`(\\bseason) ${number - 1}$`, "i");
  const unnumbered = previousName.trim().replace(previousNumber, "$1");
  // The word "season" is set apart first, so that shortening a long name never cuts into it.
  const seasonWord = /( ·)? *\bseason$/i.exec(unnumbered)?.[0] ?? "";
  const base = unnumbered.slice(0, unnumbered.length - seasonWord.length);
  const ending = `${seasonWord || " · Season"} ${number}`;
  const shortened = base
    .slice(0, SEASON_NAME_MAX_LENGTH - ending.length)
    // Half of an emoji.
    .replace(/[\uD800-\uDBFF]$/, "")
    .trimEnd();
  return shortened + ending;
}
