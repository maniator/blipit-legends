import { FULL_ROSTER } from "./generateLeagueTeams";
import { BATTING_POSITIONS } from "./positions";

/** As many players as a big league team has. */
export const FULL_ROSTER_SIZE =
  FULL_ROSTER.lineup +
  FULL_ROSTER.bench +
  FULL_ROSTER.startingPitchers +
  FULL_ROSTER.reliefPitchers;
/** Relievers who last a season. The eighth comes after the bench is full. */
const ENOUGH_RELIEVERS = 7;

interface Hitter {
  position?: string;
}
interface Pitcher {
  position?: string;
  pitchingRole?: "SP" | "RP" | "SP/RP";
}
/** What counts about the players a team has: where they play, and who starts. */
export interface PlayersSoFar {
  lineup: readonly Hitter[];
  bench?: readonly Hitter[];
  pitchers: readonly Pitcher[];
}

/** The players a team still needs, in the order they matter. */
export interface MissingPlayers {
  lineup: string[];
  bench: string[];
  pitchers: ("SP" | "RP")[];
}

/** Positions that stand for one job on the bench, the first of them for a newcomer. */
const BENCH_JOBS = [
  ["C"],
  ["SS", "2B", "IF"],
  ["CF", "LF", "RF", "OF"],
  ["1B", "3B", "DH"],
] as const;

const isPlayedBy = (hitters: readonly Hitter[], job: readonly string[]): boolean =>
  hitters.some(({ position }) => position !== undefined && job.includes(position));

export const hasBackupCatcher = ({ bench = [] }: PlayersSoFar): boolean =>
  isPlayedBy(bench, BENCH_JOBS[0]);

export const rosterSize = ({ lineup, bench = [], pitchers }: PlayersSoFar): number =>
  lineup.length + bench.length + pitchers.length;

/**
 * Who has to join for a team of 26 that leaves out nobody it has. The nine in the lineup come first,
 * since there is no game without them, then a second catcher, five starters and the relievers. A team
 * with 26 or more only gets what its lineup needs, and one without any pitcher gets a starter.
 */
export function missingPlayers(team: PlayersSoFar): MissingPlayers {
  const { lineup, bench = [], pitchers } = team;
  const missing: MissingPlayers = {
    lineup: BATTING_POSITIONS.filter((position) => !isPlayedBy(lineup, [position])).slice(
      0,
      Math.max(0, BATTING_POSITIONS.length - lineup.length),
    ),
    bench: [],
    pitchers: [],
  };
  let room = FULL_ROSTER_SIZE - rosterSize(team) - missing.lineup.length;
  const add = <T>(list: T[], player: T, count = 1) => {
    for (let i = 0; i < count && room > 0; i++, room--) list.push(player);
  };

  // Old saves say who starts only with the position.
  const starters = pitchers.filter(
    ({ pitchingRole, position }) => (pitchingRole ?? position) === "SP",
  ).length;
  const relievers = pitchers.length - starters;
  if (!hasBackupCatcher(team)) add(missing.bench, "C");
  add(missing.pitchers, "SP", FULL_ROSTER.startingPitchers - starters);
  add(missing.pitchers, "RP", ENOUGH_RELIEVERS - relievers);
  const jobs = [
    ...BENCH_JOBS.slice(1).filter((job) => !isPlayedBy(bench, job)),
    ...BENCH_JOBS.slice(1),
  ];
  for (const [position] of jobs) {
    if (bench.length + missing.bench.length < FULL_ROSTER.bench) add(missing.bench, position);
  }
  add(missing.pitchers, "RP", room);
  if (pitchers.length + missing.pitchers.length === 0) missing.pitchers.push("SP");
  return missing;
}

/** How many players are missing in all. */
export const countMissing = ({ lineup, bench, pitchers }: MissingPlayers): number =>
  lineup.length + bench.length + pitchers.length;
