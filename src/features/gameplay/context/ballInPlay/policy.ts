import type { Strategy } from "../playerTypes";

/**
 * What players choose to do. Each function answers one question from the
 * situation, and the physics then decides whether the choice works out. Later,
 * a manager's order or a player's own judgement can replace an answer here
 * without touching the rest of the model.
 */

export interface DiveSituation {
  outfielder: boolean;
  /** How much of the dive's reach the ball needs: 0 almost standing, 1 full stretch. */
  stretch: number;
  outs: number;
  runnersOn: boolean;
}

/** A missed dive in the outfield lets the ball roll, so outfielders pick their moments. */
export const choosesToDive = ({ outfielder, stretch, outs, runnersOn }: DiveSituation): boolean => {
  if (!outfielder) return stretch < 0.9;
  if (outs === 2) return stretch < 0.8;
  return stretch < (runnersOn ? 0.5 : 0.65);
};

/** Seconds of daylight a runner wants before going for another base. */
const RUNNER_CAUTION: Record<Strategy, number> = {
  aggressive: 0.1,
  contact: 0.2,
  balanced: 0.25,
  power: 0.25,
  patient: 0.4,
};

export interface ExtraBaseSituation {
  /** Seconds by which the runner would beat the throw. */
  margin: number;
  strategy: Strategy;
  outs: number;
  /** The base in question: 2, 3 or 4 (home). */
  base: number;
}

/** Runners take a base only when they are sure of it. */
export const takesExtraBase = ({ margin, strategy, outs, base }: ExtraBaseSituation): boolean => {
  let needed = RUNNER_CAUTION[strategy];
  if (base === 4 && outs === 2) needed -= 0.15;
  // Second base is a shorter gamble, taken on the way.
  if (base === 2) needed -= 0.25;
  // Never make the first or third out at third base.
  if (base === 3 && outs !== 1) needed += 0.1;
  return margin >= needed;
};

export type InfieldTarget = "first" | "lead" | "none";

export interface InfieldThrowSituation {
  outs: number;
  /** Seconds by which each throw would beat its runner. */
  marginAtFirst: number;
  /** Null when no runner is forced. */
  marginOnLead: number | null;
  /** Whether a relay after the force would likely get the batter too. */
  doublePlayLikely: boolean;
}

/** Where an infielder throws a ground ball. */
export const choosesInfieldThrow = ({
  outs,
  marginAtFirst,
  marginOnLead,
  doublePlayLikely,
}: InfieldThrowSituation): InfieldTarget => {
  const leadIsOut = marginOnLead !== null && marginOnLead > 0;
  if (outs === 2) {
    if (leadIsOut && marginOnLead > marginAtFirst) return "lead";
    return marginAtFirst > 0 ? "first" : "none";
  }
  if (leadIsOut && (doublePlayLikely || marginOnLead > 0.2 || marginAtFirst <= 0)) return "lead";
  return marginAtFirst > 0 ? "first" : "none";
};
