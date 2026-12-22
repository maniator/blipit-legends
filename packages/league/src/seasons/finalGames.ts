import type { SeasonGameRecord } from "./types";

/** The id of a game of the final. It is fixed, so that a game can't be added twice. */
export const finalGameId = (seasonId: string, number: number): string =>
  `${seasonId}:final:${number}`;

/** Which game of the final this is, from 1 up, or null for a game of the regular season. */
export const finalGameNumber = ({ id }: Pick<SeasonGameRecord, "id">): number | null => {
  const number = /:final:(\d+)$/.exec(id)?.[1];
  return number === undefined ? null : Number(number);
};

export const isFinalGame = (game: Pick<SeasonGameRecord, "id">): boolean =>
  finalGameNumber(game) !== null;
