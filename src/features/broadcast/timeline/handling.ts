import { getMotionInfo } from "@blipit/scene3d/motion";
import type { MotionName } from "@blipit/scene3d/motion/types";

/** How soon somebody can do something after getting to the ball, or after missing it. */

/** Dives, which someone goes into at a run and lies on the grass after. */
export const DIVES: ReadonlySet<MotionName> = new Set(["field_dive", "field_layout"]);

/** Seconds after contact at which fielders set off. */
export const REACT = 0.28;

export const leadOf = (motion: MotionName): number => getMotionInfo(motion).markers.catch ?? 0.5;
const restOf = (motion: MotionName): number => getMotionInfo(motion).duration - leadOf(motion);

/** Whether a catch leaves someone lying on the grass, or still up in the air against the wall. */
const goesDown = (motion: MotionName): boolean => DIVES.has(motion) || motion === "field_wall_leap";

/** Seconds an outfielder who took a fly at a run needs to come to a stand. */
export const PULLS_UP = 1.2;

/** Seconds from a dive that came up empty to going after the ball again. */
export const upAgain = (motion: MotionName): number => restOf(motion) * 0.95;

/** Earliest a fielder with the ball can take a step with it. */
export const stepsAfter = (caughtAt: number, motion: MotionName): number =>
  caughtAt +
  (goesDown(motion) ? restOf(motion) * 0.9 : motion === "field_catch_run" ? PULLS_UP : 0.45);

/** Earliest a fielder can get rid of the ball after securing it. */
export const quickestRelease = (caughtAt: number, motion: MotionName): number => {
  const after = restOf(motion);
  // Someone lying on the grass has to get up first,
  // and an outfielder who took it at a full run has to pull up.
  const recover = goesDown(motion)
    ? after * 0.9
    : motion === "field_catch_run"
      ? PULLS_UP
      : Math.min(0.75, after * 0.55);
  return caughtAt + recover + (getMotionInfo("field_throw").markers.release ?? 0.5) * 0.8;
};
