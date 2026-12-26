import type { ScheduleRound } from "./types";

export function shuffled<T>(items: T[], random: () => number): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * Everyone meets everyone once, and no team hosts more than one series more or less than it visits.
 * With an odd number of teams, each hosts exactly half and rests for one round.
 *
 * The teams sit in a circle where one keeps its seat and the others move up one seat per round. A
 * team hosts from the odd seats, so it is home and away in turn. The team that keeps its seat takes
 * turns too.
 */
export function meetOnce(teams: string[]): ScheduleRound[] {
  const seated: (string | null)[] = teams.length % 2 === 0 ? teams : [null, ...teams];
  const [staying, ...moving] = seated;
  const lastSeat = seated.length - 1;

  return Array.from({ length: lastSeat }, (_, round) => {
    const atSeat = (seat: number) =>
      seat === 0 ? staying : moving[(seat - 1 - round + lastSeat) % lastSeat];

    const series: ScheduleRound = [];
    for (let seat = 0; seat < seated.length / 2; seat++) {
      const team = atSeat(seat);
      const opponent = atSeat(lastSeat - seat);
      if (team === null || opponent === null) continue;
      const hosts = seat === 0 ? round % 2 === 1 : seat % 2 === 1;
      series.push(hosts ? { home: team, away: opponent } : { home: opponent, away: team });
    }
    return series;
  });
}

export const swapHomes = (rounds: ScheduleRound[]): ScheduleRound[] =>
  rounds.map((round) => round.map(({ home, away }) => ({ home: away, away: home })));

/**
 * Rounds in which every team hosts as many series as it visits, or one more or less when it plays
 * an odd number of them. Pairs that meet again swap homes each time.
 */
export function evenHomeRounds(
  teamIds: string[],
  meetingsPerPair: number,
  random: () => number,
): ScheduleRound[] {
  const rounds = meetOnce(shuffled(teamIds, random));
  const swapped = swapHomes(rounds);
  return Array.from({ length: meetingsPerPair }, (_, meeting) =>
    meeting % 2 === 0 ? rounds : swapped,
  ).flat();
}
