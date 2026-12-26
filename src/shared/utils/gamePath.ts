const GAME_PATH = "/game";

/** Whether the address is one where a game is played: any game, or a league game's own page. */
export const isGamePath = (pathname: string): boolean =>
  pathname === GAME_PATH || pathname.startsWith(`${GAME_PATH}/`);

/** The page of one league game. It only exists on the device that has the season. */
export const leagueGamePath = (seasonGameId: string): string =>
  `${GAME_PATH}/league/${encodeURIComponent(seasonGameId)}`;

/** A game links back to its day, even when its result advanced the season. */
export const leagueSchedulePath = (seasonId: string, day?: number): string =>
  `/leagues/${encodeURIComponent(seasonId)}/schedule${day === undefined ? "" : `?day=${day}`}`;
