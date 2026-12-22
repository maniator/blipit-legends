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

/** What the names need of a season. Players name its leagues, so no name here may be fixed. */
export type SeasonLeagues = { leagues: readonly { readonly name: string }[] };

/** The name of one of a season's two leagues. */
export const leagueNameOf = ({ leagues }: SeasonLeagues, index: 0 | 1): string =>
  leagues[index]?.name ?? `League ${index + 1}`;

/** A league's name after "the", which it may begin with itself. */
export const withThe = (name: string): string => `the ${name.replace(/^the /i, "")}`;

export const roundNames = (season: SeasonLeagues, round: PlayoffRound): RoundNames => {
  if (round === "final") {
    return { title: "The final", name: "The final", next: null, short: "Final" };
  }
  const isWithinLeague = /^(east|west)-/.test(round);
  const league = isWithinLeague ? leagueNameOf(season, round.startsWith("east") ? 0 : 1) : null;
  if (!round.includes("semi")) {
    const title = `${league} final`;
    return { title, name: title, next: "the final", short: "Lg final" };
  }
  const name = league ? `${league} semifinal` : "Semifinal";
  return {
    title: `${name} ${round.slice(-1)}`,
    name,
    next: league ? `${withThe(league)} final` : "the final",
    short: "Semi",
  };
};

/** Whether the title is decided in it. */
export const isTheFinal = (round: PlayoffRound): boolean => round === "final";

/** Within a sentence, such as "their semifinal" or "the East League final". */
export const roundInText = (
  season: SeasonLeagues,
  round: PlayoffRound,
  whose: "their" | "your" | "the",
): string =>
  round.includes("semi") ? `${whose} semifinal` : withThe(roundNames(season, round).name);

/** One of several series within a sentence, such as "semifinal 2" or "the West League final". */
export const seriesInText = (season: SeasonLeagues, round: PlayoffRound): string => {
  const { title } = roundNames(season, round);
  return round.startsWith("semi") ? title.replace(/^Semifinal/, "semifinal") : withThe(title);
};

/** Such as "The final, game 2". */
export const playoffGameName = (season: SeasonLeagues, { round, number }: PlayoffGame): string =>
  `${roundNames(season, round).name}, game ${number}`;

/** What follows a season's regular games, to go with "the". */
export const playoffsWord = (season: Pick<SeasonRecord, "playoffFormat">): "final" | "playoffs" =>
  hasSemifinals(season) ? "playoffs" : "final";
