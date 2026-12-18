import type { PlayLogEntry } from "@feat/gameplay/context/gameLogTypes";
import { Hit } from "@shared/constants/hitTypes";

/** Count the same recorded hits for the line score and for an optional half-inning recap. */
export function countTeamHits(
  log: readonly PlayLogEntry[],
  { team, inning }: { team: 0 | 1; inning?: number },
): number {
  return log.filter(
    (play) =>
      play.team === team &&
      play.event !== Hit.Walk &&
      (inning === undefined || play.inning === inning),
  ).length;
}
