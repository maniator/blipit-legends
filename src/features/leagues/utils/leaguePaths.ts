export const seasonTeamPath = (seasonId: string, seasonTeamId: string): string =>
  `/leagues/${encodeURIComponent(seasonId)}/teams/${encodeURIComponent(seasonTeamId)}`;

export const seasonPlayerPath = (
  seasonId: string,
  seasonTeamId: string,
  playerId: string,
): string => `${seasonTeamPath(seasonId, seasonTeamId)}/players/${encodeURIComponent(playerId)}`;

/**
 * Where the player page's Back button leads, for a link that isn't on the player's team page:
 * `navigate(seasonPlayerPath(...), { state })`. Without it, Back leads to the team.
 */
export type SeasonPlayerLocationState = {
  back: {
    to: string;
    label: string;
    /** `to` is the page before this one, so Back can return to the spot that was left. */
    isPrevious?: boolean;
  };
} | null;
