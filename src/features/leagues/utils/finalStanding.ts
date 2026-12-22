import type { FinalSeries } from "@blipit/league";

/** One sentence or two on how the final stands, for the season page and before a game. */
export const finalStanding = (
  { firstPlace, secondPlace, wins, winner, loser }: FinalSeries,
  nameOf: (seasonTeamId: string) => string,
): string => {
  if (winner && loser) return `${nameOf(winner)} won it ${wins[winner]}–${wins[loser]}.`;
  const [first, second] = [wins[firstPlace], wins[secondPlace]];
  if (first + second === 0) {
    return (
      `${nameOf(firstPlace)} against ${nameOf(secondPlace)}. ` +
      "The first to win two games takes the title. First place hosts games 1 and 3."
    );
  }
  if (first === second) return `Tied ${first}–${second}. The next game decides the title.`;
  const leader = first > second ? firstPlace : secondPlace;
  return `${nameOf(leader)} lead 1–0 and can win the title in the next game.`;
};
