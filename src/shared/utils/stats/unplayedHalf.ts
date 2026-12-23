/** What a line score shows for a last half inning that the home team didn't need. */
export const UNPLAYED_HALF = "X";

interface Final {
  awayRuns: number;
  homeRuns: number;
  /** What the home team scored in the last inning: 0 when it didn't bat. */
  homeRunsInLast: number;
}

/** True when the home team was ahead before its last half inning, which is then not played. */
export const isLastHalfUnplayed = ({ awayRuns, homeRuns, homeRunsInLast }: Final): boolean =>
  homeRuns - homeRunsInLast > awayRuns;
