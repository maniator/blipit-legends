import * as React from "react";

import { type State, useSimulationCommandReader } from "@feat/gameplay/context/index";

export type UseGameRefsOptions = Pick<State, "atBat" | "batterIndex" | "pendingDecision">;

/** An answered prompt holds only for the current plate appearance. */
export const useGameRefs = ({
  atBat,
  batterIndex,
  pendingDecision,
}: UseGameRefsOptions): { skipDecision: boolean } => {
  const version = useSimulationCommandReader()?.restoreVersion ?? 0;
  const pending = pendingDecision !== null;
  // A first-pitch out or intentional walk can leave the count at 0–0.
  // Pinch hitters and steals keep the same team and lineup slot.
  const slot = batterIndex[atBat];
  const [previous, setPrevious] = React.useState({ version, atBat, slot, pending, skip: false });

  // Publish eligibility in the same commit as the lineup change. A passive effect
  // lets Instant deliver the next pitch with the previous batter's answer.
  const answered = previous.pending && !pending;
  const sameBatter =
    previous.version === version && previous.atBat === atBat && previous.slot === slot;
  const skipDecision = sameBatter && (previous.skip || answered);
  if (!sameBatter || previous.pending !== pending) {
    setPrevious({ version, atBat, slot, pending, skip: skipDecision });
  }
  return { skipDecision };
};
