/** What a line score shows for a last half inning that the home team didn't need. */
export const UNPLAYED_HALF = "X";

interface Final {
  awayRuns: number;
  homeRuns: number;
  /** What the home team scored in each inning, up to the last one of the game. */
  homeRunsByInning: readonly (number | undefined)[];
  innings: number;
}

/**
 * True when the home team was ahead before its last half inning, which is then not played. False
 * for an old save without its runs by inning, as nothing says when they scored.
 */
export const isLastHalfUnplayed = ({
  awayRuns,
  homeRuns,
  homeRunsByInning,
  innings,
}: Final): boolean => {
  const known = Array.from(homeRunsByInning, (runs) => runs ?? 0);
  if (known.reduce((sum, runs) => sum + runs, 0) !== homeRuns) return false;
  return homeRuns - (known[innings - 1] ?? 0) > awayRuns;
};
