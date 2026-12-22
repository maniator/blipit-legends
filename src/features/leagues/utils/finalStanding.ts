import type { PlayoffSeries } from "@blipit/league";

/** One sentence or two on how the final stands, for the season page and before a game. */
export const finalStanding = (
  { higherSeed, lowerSeed, wins, winner, loser }: PlayoffSeries,
  nameOf: (seasonTeamId: string) => string,
): string => {
  if (winner && loser) return `${nameOf(winner)} won it ${wins[winner]}–${wins[loser]}.`;
  const [first, second] = [wins[higherSeed], wins[lowerSeed]];
  if (first + second === 0) {
    return (
      `${nameOf(higherSeed)} against ${nameOf(lowerSeed)}. ` +
      "The first to win two games takes the title. First place hosts games 1 and 3."
    );
  }
  if (first === second) return `Tied ${first}–${second}. The next game decides the title.`;
  const leader = first > second ? higherSeed : lowerSeed;
  return `${nameOf(leader)} lead 1–0 and can win the title in the next game.`;
};
