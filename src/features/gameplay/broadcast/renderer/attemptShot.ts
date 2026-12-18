import { ATTEMPT } from "../model/actionClock";
import { BASES, clamp01, distanceXZ, interpolate, MOUND } from "../model/field";
import type { AnimatedPlayer, Vec3 } from "../model/types";
import { follow } from "./actionShots";

/** Establish the steal before the runner breaks. Cut on release, then
 * show the runner racing the throw. The cut list is identical for both
 * rulings and contains no reference to the post-event snapshot. */
export function attemptShot(runner: AnimatedPlayer, ball: Vec3) {
  const { phase, destination } = runner.attempt!;
  const [x, , z] = runner.position;
  const chest: Vec3 = [x, 1, z];
  if (phase < ATTEMPT.release) {
    // Look across the break from the side beyond the mound.
    const eye: Vec3 = destination === 2 ? [17, 8, 8] : [15, 9, -4];
    const center = interpolate(chest, MOUND, 0.36);
    center[1] = 1;
    return follow(eye, center, Math.max(12, 1.11 * distanceXZ(chest, MOUND)));
  }
  if (phase < ATTEMPT.throw) {
    return follow([-6.75, 3.65, -9.6], [0, 1.12, -0.38], 5.6);
  }
  const eye: Vec3 = destination === 2 ? [24, 8, 15] : [29.5, 8.3, 16];
  const gap = distanceXZ(chest, ball);
  const mix = clamp01((phase - ATTEMPT.throw) / 0.14);
  // Begin on the closing lane so the lens never has to chase the throw
  // across the entire infield. Both runner and receiver stay in the crop.
  const middle = interpolate(chest, BASES[destination], 0.39);
  middle[1] = runner.motion === "slide" ? 0.74 : 1;
  const target = interpolate(
    middle,
    ball,
    Math.min(0.24, 0.24 * mix) * clamp01((ATTEMPT.catch - phase) / 0.085),
  );
  return follow(
    eye,
    target,
    Math.max(5.7, 5 + distanceXZ(chest, BASES[destination]) * 1.3, Math.min(14, gap * 0.74)),
  );
}
