import type { PlayoffSeries } from "@blipit/league";

import { roundNames, type SeasonLeagues } from "./playoffNames";

/** How many wins it takes, and which games the higher team hosts. */
const OPENING: Record<PlayoffSeries["bestOf"], [string, string]> = {
  3: ["two", "1 and 3"],
  5: ["three", "1, 2 and 5"],
  7: ["four", "1, 2, 6 and 7"],
};

/** One sentence or two on how a series stands, for the season page and before a game. */
export const seriesStanding = (
  season: SeasonLeagues,
  { round, bestOf, higherSeed, lowerSeed, wins, winner, loser }: PlayoffSeries,
  nameOf: (seasonTeamId: string) => string,
): string => {
  const { next } = roundNames(season, round);
  if (winner && loser) {
    const score = `${wins[winner]}–${wins[loser]}`;
    return next
      ? `${nameOf(winner)} won it ${score} and reached ${next}.`
      : `${nameOf(winner)} won it ${score}.`;
  }

  const needed = (bestOf + 1) / 2;
  const [first, second] = [wins[higherSeed], wins[lowerSeed]];
  if (first + second === 0) {
    const [count, homeGames] = OPENING[bestOf];
    // The winner of a division is seeded above teams of its league that won more games.
    const isWithinLeague = /^(east|west)-/.test(round);
    return (
      `${nameOf(higherSeed)} against ${nameOf(lowerSeed)}. ` +
      `The first to win ${count} games ${next ? `reaches ${next}` : "takes the title"}. ` +
      `${nameOf(higherSeed)} ${isWithinLeague ? "are seeded higher" : "finished higher"} and host games ${homeGames}.`
    );
  }
  if (first === second) {
    const decides = next ? `decides who reaches ${next}` : "decides the title";
    return `Tied ${first}–${second}.${first + 1 === needed ? ` The next game ${decides}.` : ""}`;
  }
  const leader = first > second ? higherSeed : lowerSeed;
  const [ahead, behind] = [Math.max(first, second), Math.min(first, second)];
  const canWin = next ? `reach ${next}` : "win the title";
  return `${nameOf(leader)} lead ${ahead}–${behind}${
    ahead + 1 === needed ? ` and can ${canWin} in the next game` : ""
  }.`;
};
