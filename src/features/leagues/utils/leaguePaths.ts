export const seasonTeamPath = (seasonId: string, seasonTeamId: string): string =>
  `/leagues/${encodeURIComponent(seasonId)}/teams/${encodeURIComponent(seasonTeamId)}`;

export const seasonPlayerPath = (
  seasonId: string,
  seasonTeamId: string,
  playerId: string,
): string => `${seasonTeamPath(seasonId, seasonTeamId)}/players/${encodeURIComponent(playerId)}`;

/**
 * The name of the page a player was opened from:
 * `navigate(seasonPlayerPath(...), { state })`. Back then returns to that very visit, with its place
 * on the page. Without it, Back opens the team's page.
 */
export type SeasonPlayerLocationState = { openedFrom: string } | null;
