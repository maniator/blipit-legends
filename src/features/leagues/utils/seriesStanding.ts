import type { PlayoffSeries } from "@blipit/league";

import { isSemifinal } from "./playoffNames";

/** One sentence or two on how a series stands, for the season page and before a game. */
export const seriesStanding = (
  { round, bestOf, higherSeed, lowerSeed, wins, winner, loser }: PlayoffSeries,
  nameOf: (seasonTeamId: string) => string,
): string => {
  const isSemi = isSemifinal(round);
  if (winner && loser) {
    const score = `${wins[winner]}–${wins[loser]}`;
    return isSemi
      ? `${nameOf(winner)} won it ${score} and reached the final.`
      : `${nameOf(winner)} won it ${score}.`;
  }

  const needed = (bestOf + 1) / 2;
  const [first, second] = [wins[higherSeed], wins[lowerSeed]];
  if (first + second === 0) {
    const [count, homeGames] = bestOf === 3 ? ["two", "1 and 3"] : ["three", "1, 2 and 5"];
    return (
      `${nameOf(higherSeed)} against ${nameOf(lowerSeed)}. ` +
      `The first to win ${count} games ${isSemi ? "reaches the final" : "takes the title"}. ` +
      `${nameOf(higherSeed)} finished higher and host games ${homeGames}.`
    );
  }
  if (first === second) {
    const decides = isSemi ? "decides who reaches the final" : "decides the title";
    return `Tied ${first}–${second}.${first + 1 === needed ? ` The next game ${decides}.` : ""}`;
  }
  const leader = first > second ? higherSeed : lowerSeed;
  const [ahead, behind] = [Math.max(first, second), Math.min(first, second)];
  const canWin = isSemi ? "reach the final" : "win the title";
  return `${nameOf(leader)} lead ${ahead}–${behind}${
    ahead + 1 === needed ? ` and can ${canWin} in the next game` : ""
  }.`;
};
