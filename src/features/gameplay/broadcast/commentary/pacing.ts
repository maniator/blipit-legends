import {
  BROADCAST_SPEED_STEPS,
  SPEED_STEPS,
} from "@feat/gameplay/components/GameControls/constants";

/** Align voice cadence with the same slider position in either presentation.
 * Physical play timing still uses the original, mode-specific interval. */
export function commentaryInterval(speed: number): number {
  const index = BROADCAST_SPEED_STEPS.findIndex((interval) => interval === speed);
  return SPEED_STEPS[index] ?? speed;
}
