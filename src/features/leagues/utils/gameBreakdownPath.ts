/** The page with the line score and player stats of one finished league game. */
export const gameBreakdownPath = (seasonId: string, seasonGameId: string): string =>
  `/leagues/${encodeURIComponent(seasonId)}/games/${encodeURIComponent(seasonGameId)}`;

/**
 * What a link to the page passes as its state: the name of the page it is on, for the Back button.
 * Back then returns to that very visit, with its place on the page. Without it, Back leads to the
 * season's schedule.
 */
export type GameBreakdownLocationState = { openedFrom: string } | null;
