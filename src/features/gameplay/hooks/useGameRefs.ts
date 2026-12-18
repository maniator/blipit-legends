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
  // Track decision transitions - skip re-evaluation immediately after a decision resolves
  const version = useSimulationCommandReader()?.restoreVersion ?? 0;
  const [skippedAt, setSkippedAt] = React.useState<number | null>(null);
  const previousVersion = React.useRef(version);
  const prevPendingDecision = React.useRef<DecisionType | null>(pendingDecision);

  React.useEffect(() => {
    // Restoring a different snapshot can clear a prompt without answering it.
    if (
      previousVersion.current === version &&
      prevPendingDecision.current !== null &&
      pendingDecision === null
    ) {
      setSkippedAt(version);
    }
    previousVersion.current = version;
    prevPendingDecision.current = pendingDecision;
  }, [pendingDecision, version]);

  // Reset skip when a new batter comes to the plate (count returns to 0-0 from non-zero).
  // This allows decisions to be re-evaluated for each new at-bat.
  const prevCountRef = React.useRef({ balls, strikes });
  React.useEffect(() => {
    const prev = prevCountRef.current;
    if (balls === 0 && strikes === 0 && (prev.balls > 0 || prev.strikes > 0)) {
      setSkippedAt(null);
    }
    prevCountRef.current = { balls, strikes };
  }, [balls, strikes]);

  return { skipDecision: skippedAt === version };
};
