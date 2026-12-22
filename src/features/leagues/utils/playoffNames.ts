import type { PlayoffGame, PlayoffRound } from "@blipit/league";
import { hasSemifinals } from "@blipit/league";
import type { SeasonRecord } from "@feat/league/storage/types";

interface RoundNames {
  /** The heading of the series. */
  title: string;
  /** Without the number of the semifinal, because a team plays in only one. */
  name: string;
  /** What the winner reaches, or null for the title itself. */
  next: string | null;
  /** To count its games in a narrow column. */
  short: string;
}

const semifinal = (number: 1 | 2, league?: "East" | "West"): RoundNames => ({
  title: league ? `${league} semifinal ${number}` : `Semifinal ${number}`,
  name: league ? `${league} semifinal` : "Semifinal",
  next: league ? `the ${league} League final` : "the final",
  short: "Semi",
});

const leagueFinal = (league: "East" | "West"): RoundNames => ({
  title: `${league} League final`,
  name: `${league} League final`,
  next: "the final",
  short: "Lg final",
});

export const ROUND_NAMES: Record<PlayoffRound, RoundNames> = {
  semi1: semifinal(1),
  semi2: semifinal(2),
  "east-semi1": semifinal(1, "East"),
  "east-semi2": semifinal(2, "East"),
  "west-semi1": semifinal(1, "West"),
  "west-semi2": semifinal(2, "West"),
  "east-final": leagueFinal("East"),
  "west-final": leagueFinal("West"),
  final: { title: "The final", name: "The final", next: null, short: "Final" },
};

/** Whether the title is decided in it. */
export const isTheFinal = (round: PlayoffRound): boolean => round === "final";

/** Within a sentence, such as "their semifinal" or "the East League final". */
export const roundInText = (round: PlayoffRound, whose: "their" | "your" | "the"): string =>
  round.includes("semi")
    ? `${whose} semifinal`
    : `the ${ROUND_NAMES[round].name.replace("The ", "")}`;

/** One of several series within a sentence, such as "East semifinal 2" or "the West League final". */
export const seriesInText = (round: PlayoffRound): string => {
  const { title } = ROUND_NAMES[round];
  if (!round.includes("semi")) return `the ${title.replace("The ", "")}`;
  return title.replace(/^Semifinal/, "semifinal");
};

/** Such as "The final, game 2". */
export const playoffGameName = ({ round, number }: PlayoffGame): string =>
  `${ROUND_NAMES[round].name}, game ${number}`;

/** What follows a season's regular games, to go with "the". */
export const playoffsWord = (season: Pick<SeasonRecord, "playoffFormat">): "final" | "playoffs" =>
  hasSemifinals(season) ? "playoffs" : "final";
