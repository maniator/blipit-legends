import * as React from "react";

import { DecisionType } from "@feat/gameplay/context/index";

export interface UseGameRefsOptions {
  /** Identifies the current plate appearance; changes whenever a new one starts. */
  atBatKey: string;
  pendingDecision: DecisionType | null;
}

/**
 * Tracks whether to skip decision re-evaluation after a decision resolves.
 * Returns a boolean value (not a ref) for proper React data flow.
 */
export const useGameRefs = ({
  atBatKey,
  pendingDecision,
}: UseGameRefsOptions): { skipDecision: boolean } => {
  // Track decision transitions - skip re-evaluation immediately after a decision resolves
  const [skipDecision, setSkipDecision] = React.useState(false);
  const prevPendingDecision = React.useRef<DecisionType | null>(pendingDecision);

  React.useEffect(() => {
    if (prevPendingDecision.current !== null && pendingDecision === null) {
      setSkipDecision(true);
    }
    prevPendingDecision.current = pendingDecision;
  }, [pendingDecision]);

  // Reset skip when a new batter comes to the plate, so decisions are re-evaluated for
  // each at-bat. The count can't signal this: an at-bat that ends on its first pitch
  // never leaves 0-0. This effect must stay after the one above so that a decision that
  // itself ends the at-bat (e.g. a bunt) doesn't skip the next batter's decisions.
  React.useEffect(() => {
    setSkipDecision(false);
  }, [atBatKey]);

  return { skipDecision };
};
