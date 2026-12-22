import type { GroundPoint } from "@feat/broadcast/field/geometry";
import { coachSpot, distance, dugoutSpot } from "@feat/broadcast/field/geometry";

/** How coaches get from the dugout to their boxes, for them and for whoever throws across it. */

/** Metres a second. */
export const STROLL = 1.8;
export const SETS_OFF = 0.3;

/** Short breaks pick coaches up on the way to their boxes. */
export const walkOutFrom = (dugout: GroundPoint, post: GroundPoint, ready: number): GroundPoint => {
  const k = Math.min(1, (Math.max(0, ready - 2) * STROLL) / distance(dugout, post));
  return [post[0] + (dugout[0] - post[0]) * k, post[1] + (dugout[1] - post[1]) * k];
};

/** When the coach with the longer walk is between the mound and the plate, if ever. */
export const coachCrosses = (team: 0 | 1, ready: number): number | null => {
  const post = coachSpot(team === 1 ? "third" : "first");
  const from = walkOutFrom(dugoutSpot(team), post, ready);
  if (Math.sign(from[0]) === Math.sign(post[0])) return null;
  const share = from[0] / (from[0] - post[0]);
  return SETS_OFF + (distance(from, post) * share) / STROLL;
};
