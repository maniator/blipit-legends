import * as React from "react";

import { type DecisionType, useSimulationCommandReader } from "@feat/gameplay/context/index";

export interface UseGameRefsOptions {
  strikes: number;
  balls: number;
  pendingDecision: DecisionType | null;
}

/**
 * Tracks whether to skip decision re-evaluation after a decision resolves.
 * Returns a boolean value (not a ref) for proper React data flow.
 */
export const useGameRefs = ({
  strikes,
  balls,
  pendingDecision,
}: UseGameRefsOptions): { skipDecision: boolean } => {
  const version = useSimulationCommandReader()?.restoreVersion ?? 0;
  const pending = pendingDecision !== null;
  const freshCount = balls === 0 && strikes === 0;
  const [previous, setPrevious] = React.useState({ version, pending, freshCount, skip: false });

  // Publish eligibility in the same commit as the count. A passive effect
  // lets Instant deliver the next pitch with the previous batter's answer.
  const answered = previous.pending && !pending;
  const newCount = freshCount && !previous.freshCount;
  const skipDecision = previous.version === version && !newCount && (previous.skip || answered);
  if (
    previous.version !== version ||
    previous.pending !== pending ||
    previous.freshCount !== freshCount
  ) {
    setPrevious({ version, pending, freshCount, skip: skipDecision });
  }
  return { skipDecision };
};
