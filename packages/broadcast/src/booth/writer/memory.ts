import type { PlayEvent, State } from "@feat/gameplay/context/index";

import type { ManagerStory } from "./managerMoves";
import { createManagerMoves } from "./managerMoves";

/**
 * What the booth has personally watched. State snapshots carry totals but not order, so streaks
 * and long at-bats are remembered here, and forgotten the moment a play is missed.
 */
export interface BoothMemory {
  /** Take in a play once its outcome is public. Safe to call repeatedly with the same event. */
  watched(event: PlayEvent): void;
  retiredInARow(pitchingTeam: 0 | 1): number;
  pitchesThisAtBat(): number;
  /** The manager's decision that the last play followed up on, until somebody has told it. */
  story(): ManagerStory | null;
  storyTold(): void;
  /** False for saves whose play log does not go back to the first inning. */
  logsComplete(state: State): boolean;
}

export const createMemory = (): BoothMemory => {
  let lastSeq: number | null = null;
  let retired: [number, number] = [0, 0];
  let seen = 0;
  const moves = createManagerMoves();

  return {
    watched(event) {
      if (event.seq === lastSeq) return;
      if (lastSeq !== null && event.seq !== lastSeq + 1) {
        retired = [0, 0];
        seen = 0;
        moves.forget();
      }
      lastSeq = event.seq;
      moves.watched(event);
      if (event.kind === "session") {
        retired = [0, 0];
        seen = 0;
        return;
      }
      if (event.kind !== "pitch") {
        if (event.kind === "steal" && event.endsHalf) seen = 0;
        return;
      }
      const pitching = (1 - event.battingTeam) as 0 | 1;
      seen = event.result === null && !event.endsHalf ? seen + 1 : 0;
      if (event.result === null) return;
      const batterRetired = event.moves.some((m) => m.from === "batter" && m.to === "out");
      retired[pitching] = batterRetired ? retired[pitching] + 1 : 0;
    },
    retiredInARow: (team) => retired[team],
    pitchesThisAtBat: () => seen,
    story: moves.story,
    storyTold: moves.storyTold,
    logsComplete(state) {
      // Every run needs a plate appearance; a log that starts mid-game leaves runs unexplained.
      const logged = state.outLog.length + state.playLog.length;
      return logged >= (state.inning - 1) * 6;
    },
  };
};
