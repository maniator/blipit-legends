import * as React from "react";

import type { DecisionType, State } from "@feat/gameplay/context/index";

export interface UseGameRefsOptions {
  inning: number;
  atBat: number;
  batterIndex: [number, number];
  /** Bumped on each in-game save load, which can restore the same plate appearance. */
  loadCount: number;
  pendingDecision: DecisionType | null;
  baseRunnerIds?: State["baseRunnerIds"];
  substitutedOut?: State["substitutedOut"];
}

/**
 * Tracks whether to skip decision re-evaluation after a decision resolves.
 * Returns boolean values (not refs) for proper React data flow.
 */
export const useGameRefs = ({
  inning,
  atBat,
  batterIndex,
  loadCount,
  pendingDecision,
  baseRunnerIds,
  substitutedOut,
}: UseGameRefsOptions): { skipDecision: boolean; newRunner: boolean } => {
  // Track decision transitions - skip re-evaluation immediately after a decision resolves
  const [skipDecision, setSkipDecision] = React.useState(false);
  // A pinch runner came in whose steal has not been offered yet, whatever else was answered.
  const [newRunner, setNewRunner] = React.useState(false);
  const prevRunners = React.useRef(baseRunnerIds);
  const prevPendingDecision = React.useRef<DecisionType | null>(pendingDecision);

  React.useEffect(() => {
    if (prevPendingDecision.current !== null && pendingDecision === null) {
      setSkipDecision(true);
      const { kind } = prevPendingDecision.current;
      if (kind === "steal" || kind === "ibb_or_steal") setNewRunner(false);
    }
    prevPendingDecision.current = pendingDecision;
  }, [pendingDecision]);

  const out = substitutedOut?.[atBat as 0 | 1];
  React.useEffect(() => {
    const replaced = prevRunners.current?.some(
      (id) => id && out?.includes(id) && !baseRunnerIds?.includes(id),
    );
    if (replaced) setNewRunner(true);
    prevRunners.current = baseRunnerIds;
  }, [baseRunnerIds, out]);

  // Reset skip when a new batter comes to the plate or a save is loaded, so decisions are re-evaluated for
  // each at-bat. The count can't signal this: an at-bat that ends on its first pitch
  // never leaves 0-0. This effect must stay after the one above so that a decision that
  // itself ends the at-bat (e.g. a bunt) doesn't skip the next batter's decisions.
  const batterSlot = batterIndex[atBat];
  React.useEffect(() => {
    setSkipDecision(false);
    setNewRunner(false);
  }, [inning, atBat, batterSlot, loadCount]);

  return { skipDecision, newRunner };
};
