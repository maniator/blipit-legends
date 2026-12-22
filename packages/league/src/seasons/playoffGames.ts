import type { SeasonGameRecord } from "./types";

/**
 * The series of all playoffs. First place meets fourth in a first semifinal, and second place
 * meets third in a second one. With two leagues, each has its own semifinals and final.
 */
const ROUNDS = [
  "semi1",
  "semi2",
  "east-semi1",
  "east-semi2",
  "west-semi1",
  "west-semi2",
  "east-final",
  "west-final",
  "final",
] as const;
export type PlayoffRound = (typeof ROUNDS)[number];

const GAME_ID = new RegExp(`:(${ROUNDS.join("|")}):(\\d+)$`);

export interface PlayoffGame {
  round: PlayoffRound;
  /** From 1 up, within its series. */
  number: number;
}

/** The id of a playoff game. It is fixed, so that a game can't be added twice. */
export const playoffGameId = (seasonId: string, { round, number }: PlayoffGame): string =>
  `${seasonId}:${round}:${number}`;

/** Which playoff game this is, or null for a game of the regular season. */
export const playoffGameOf = ({ id }: Pick<SeasonGameRecord, "id">): PlayoffGame | null => {
  const [, round, number] = GAME_ID.exec(id) ?? [];
  return round === undefined ? null : { round: round as PlayoffRound, number: Number(number) };
};

export const isPlayoffGame = (game: Pick<SeasonGameRecord, "id">): boolean =>
  playoffGameOf(game) !== null;

/** Which game of the final this is, from 1 up, or null for any other game. */
export const finalGameNumber = (game: Pick<SeasonGameRecord, "id">): number | null => {
  const playoffGame = playoffGameOf(game);
  return playoffGame?.round === "final" ? playoffGame.number : null;
};
