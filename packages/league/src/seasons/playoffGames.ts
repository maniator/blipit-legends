import type { SeasonGameRecord } from "./types";

/** The series of a playoff. First place meets fourth in the first semifinal. */
export type PlayoffRound = "semi1" | "semi2" | "final";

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
  const [, round, number] = /:(semi1|semi2|final):(\d+)$/.exec(id) ?? [];
  return round === undefined ? null : { round: round as PlayoffRound, number: Number(number) };
};

export const isPlayoffGame = (game: Pick<SeasonGameRecord, "id">): boolean =>
  playoffGameOf(game) !== null;

/** Which game of the final this is, from 1 up, or null for any other game. */
export const finalGameNumber = (game: Pick<SeasonGameRecord, "id">): number | null => {
  const playoffGame = playoffGameOf(game);
  return playoffGame?.round === "final" ? playoffGame.number : null;
};
