import type { PlayoffGame, PlayoffRound } from "@blipit/league";
import { hasSemifinals } from "@blipit/league";
import type { SeasonRecord } from "@feat/league/storage/types";

export const isSemifinal = (round: PlayoffRound): boolean => round !== "final";

export const SERIES_TITLE: Record<PlayoffRound, string> = {
  semi1: "Semifinal 1",
  semi2: "Semifinal 2",
  final: "The final",
};

/** Such as "The final, game 2". A team plays in one semifinal, so that one needs no number. */
export const playoffGameName = ({ round, number }: PlayoffGame): string =>
  `${isSemifinal(round) ? "Semifinal" : "The final"}, game ${number}`;

/** What follows a season's regular games, to go with "the". */
export const playoffsWord = (season: Pick<SeasonRecord, "playoffFormat">): "final" | "playoffs" =>
  hasSemifinals(season) ? "playoffs" : "final";
