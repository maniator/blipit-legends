import { meetOnce, shuffled, swapHomes } from "./evenHomeRounds";
import type { ScheduleRound } from "./types";

const TEAMS_PER_DIVISION = 4;
/** More series than this in a row at home, or on the road, would be a dull stretch. */
const LONGEST_STAY = 2;

/** Everyone in one division meets everyone in the other once, and hosts two of those four series. */
const meetOtherDivision = (north: string[], south: string[]): ScheduleRound[] =>
  north.map((_, round) =>
    north.map((team, i) => {
      const opponent = south[(i + round) % TEAMS_PER_DIVISION];
      const hosts = (i + Math.floor(round / 2)) % 2 === 0;
      return hosts ? { home: team, away: opponent } : { home: opponent, away: team };
    }),
  );

/** Nobody stays home or away for long, or meets the same team twice in a row. */
function isPleasant(rounds: ScheduleRound[], teams: string[]): boolean {
  return teams.every((team) => {
    let stay = 0;
    let wasHome: boolean | null = null;
    let lastOpponent = "";
    return rounds.every((round) => {
      const { home, away } = round.find((series) => series.home === team || series.away === team)!;
      const isHome = home === team;
      const opponent = isHome ? away : home;
      if (opponent === lastOpponent) return false;
      stay = isHome === wasHome ? stay + 1 : 1;
      wasHome = isHome;
      lastOpponent = opponent;
      return stay <= LONGEST_STAY;
    });
  });
}

/**
 * The 20 series of a league with two divisions of four teams. A team meets each rival of its own
 * division four times and each team of the other division twice, half of them at home.
 *
 * The second half of the season repeats the first with homes swapped.
 */
export function divisionRounds(divisions: string[][], random: () => number): ScheduleRound[] {
  if (divisions.length !== 2 || divisions.some(({ length }) => length !== TEAMS_PER_DIVISION)) {
    throw new Error("[divisionRounds] A league needs two divisions of four teams");
  }
  const [north, south] = divisions.map((teams) => shuffled(teams, random));

  const northRounds = meetOnce(north);
  const southRounds = meetOnce(south);
  const rivals = northRounds.map((round, i) => [...round, ...southRounds[i]]);
  const firstHalf = [...rivals, ...swapHomes(rivals), ...meetOtherDivision(north, south)];

  // Whether an order is pleasant depends on seats, not on who sits there, so one always turns up.
  for (;;) {
    const half = shuffled(firstHalf, random);
    const rounds = [...half, ...swapHomes(half)];
    if (isPleasant(rounds, [...north, ...south])) return rounds;
  }
}
