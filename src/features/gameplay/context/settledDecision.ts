import type { State } from "./gameStateTypes";

/**
 * Remembers in the game itself that the manager answered a decision during this at-bat, so that it
 * isn't asked again, also after a reload. A new batter starts afresh.
 */
export const trackSettledDecision = (before: State, after: State): State => {
  const team = after.atBat as 0 | 1;
  const sameAtBat =
    before.inning === after.inning &&
    before.atBat === after.atBat &&
    before.batterIndex[team] === after.batterIndex[team];

  const answered = after.pendingDecision === null ? before.pendingDecision : null;
  const aboutRunner = answered?.kind === "steal" || answered?.kind === "ibb_or_steal";
  const replacedRunner = before.baseRunnerIds?.some(
    (id) => id && after.substitutedOut?.[team]?.includes(id) && !after.baseRunnerIds?.includes(id),
  );

  const decisionSettled = sameAtBat && (before.decisionSettled || answered !== null);
  const stealNotOffered = sameAtBat && (replacedRunner || (before.stealNotOffered && !aboutRunner));
  if (
    decisionSettled === (after.decisionSettled ?? false) &&
    Boolean(stealNotOffered) === (after.stealNotOffered ?? false)
  ) {
    return after;
  }
  const { decisionSettled: _settled, stealNotOffered: _offered, ...rest } = after;
  return {
    ...rest,
    ...(decisionSettled && { decisionSettled }),
    ...(stealNotOffered && { stealNotOffered }),
  };
};
