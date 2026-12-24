import type { OfficialScore, State } from "@feat/gameplay/context/gameStateTypes";
import { Hit } from "@shared/constants/hitTypes";

/** The result of a finished game, as a season stores it. Pairs are [away, home]. */
export interface GameSummary {
  homeScore: number;
  awayScore: number;
  innings: number;
  /** Runs in each inning, per team. A half inning that was not played counts 0. */
  lineScore: [number[], number[]];
  hits: [number, number];
  /** Every pitcher who appeared, per team, the starter first. */
  pitchers: [string[], string[]];
  /** Only for games of the new engine. */
  officialScore?: OfficialScore;
  /** Everyone who batted in each spot, per team, in order. Only for games of the new engine. */
  battingOrder?: [string[][], string[][]];
  /** Who made each error, per team. Only for games of the new engine. */
  errorsBy?: [string[], string[]];
  /** No game was played because one or both rosters could not start. */
  engineFailure?: "unplayable-roster";
}

/**
 * The number of innings a finished game took. A game that ends with the last out of an inning
 * has already moved on to the top of the next one, which is never played.
 */
export const countInnings = ({ inning, atBat }: Pick<State, "inning" | "atBat">): number =>
  atBat === 0 ? inning - 1 : inning;

export const summarizeGame = ({
  score,
  inning,
  atBat,
  inningRuns,
  playLog,
  pitcherGameLog,
  officialScore,
  slotHistory,
  errorLog,
}: Pick<
  State,
  "score" | "inning" | "atBat" | "inningRuns" | "playLog" | "pitcherGameLog" | "officialScore"
> &
  Partial<Pick<State, "slotHistory" | "errorLog">>): GameSummary => {
  const innings = countInnings({ inning, atBat });
  const hitsOf = (team: 0 | 1) =>
    playLog.filter((play) => play.team === team && play.event !== Hit.Walk).length;
  const pitchersOf = (team: 0 | 1) => [
    ...new Set((pitcherGameLog?.[team] ?? []).map((entry) => entry.pitcherId)),
  ];
  const errorsBy = (team: 0 | 1) =>
    (errorLog ?? []).filter((error) => error.team === team).map(({ playerId }) => playerId);
  const runsByInning = (team: 0 | 1) =>
    Array.from({ length: innings }, (_, i) => inningRuns[team][i] ?? 0);
  return {
    homeScore: score[1],
    awayScore: score[0],
    innings,
    lineScore: [runsByInning(0), runsByInning(1)],
    hits: [hitsOf(0), hitsOf(1)],
    pitchers: [pitchersOf(0), pitchersOf(1)],
    ...(officialScore && {
      officialScore,
      battingOrder: slotHistory,
      errorsBy: [errorsBy(0), errorsBy(1)],
    }),
  };
};
