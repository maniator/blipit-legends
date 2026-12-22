import type { GroundPoint } from "@blipit/scene3d/field/geometry";
import { distance } from "@blipit/scene3d/field/geometry";
import type { GreatPlay } from "@blipit/scene3d/timeline/types";
import type { PitchEvent } from "@feat/gameplay/context/playEvents";

import type { BattedPlan } from "./battedBall";

/** Metres to the ball that make a catch on the run, or a stop, worth raising a voice for. */
const LONG_RUN = 14;
const DEEP_IN_THE_HOLE = 4.5;
/** A ball in the air is only a chase if somebody has this far to go. */
const CHASED = 9;

/** How big a moment the glove work makes of a play. A routine out is 0.1, and 0.4 earns a replay. */
export const GREATNESS: Record<GreatPlay, number> = {
  dive: 0.5,
  leap: 0.5,
  run: 0.4,
  hole: 0.4,
  turn: 0,
  snag: 0.4,
};

const metresTo = (plan: BattedPlan, from: GroundPoint): number =>
  plan.fielded ? distance(from, [plan.fielded.at[0], plan.fielded.at[2]]) : 0;

/** The outs that a fielder had to earn, told by what the picture shows. Null for a routine one. */
export const greatPlayOf = (
  event: PitchEvent,
  plan: BattedPlan,
  from: GroundPoint,
): GreatPlay | null => {
  if (!event.outs || !plan.fielded) return null;
  const { motion } = plan.fielded;
  if (event.result === "double_play") return "turn";
  if (motion === "field_dive") return "dive";
  if (motion === "field_leap") return "leap";
  const outfield = plan.fielder.endsWith("F");
  if (event.result === "line_out" && !outfield) return "snag";
  if (outfield && motion === "field_catch_run" && metresTo(plan, from) > LONG_RUN) return "run";
  const left = plan.fielder === "SS" || plan.fielder === "3B";
  if (event.result === "ground_out" && left && motion === "field_backhand")
    return metresTo(plan, from) > DEEP_IN_THE_HOLE ? "hole" : null;
  return null;
};

const IN_THE_AIR = new Set<PitchEvent["contact"]>([
  "line_drive",
  "medium_fly",
  "deep_fly",
  "pop_up",
]);

/**
 * An outfielder is after a ball in the air. Goes by the way it was hit and where it first comes
 * down, like the picture, and never by who gets it: hits and home runs count the same as outs.
 */
export const isChased = (event: PitchEvent, plan: BattedPlan, from: GroundPoint): boolean => {
  const [flight] = plan.segments;
  if (!plan.fielder.endsWith("F") || !IN_THE_AIR.has(event.contact)) return false;
  return flight?.kind === "flight" && distance(from, [flight.to[0], flight.to[2]]) > CHASED;
};
