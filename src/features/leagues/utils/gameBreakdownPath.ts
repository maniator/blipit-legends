/** The page with the line score and player stats of one finished league game. */
export const gameBreakdownPath = (seasonId: string, seasonGameId: string): string =>
  `/leagues/${encodeURIComponent(seasonId)}/games/${encodeURIComponent(seasonGameId)}`;

/** Carried in `location.state` so that Back returns to the schedule where it was left. */
export interface GameBreakdownLocationState {
  fromSchedule?: boolean;
}
