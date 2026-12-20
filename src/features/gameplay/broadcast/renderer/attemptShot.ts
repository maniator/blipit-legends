import { ATTEMPT, attemptCatch } from "../model/actionClock";
import { BASES, clamp01, distanceXZ, interpolate, MOUND } from "../model/field";
import type { AnimatedPlayer, Vec3 } from "../model/types";
import { follow } from "./actionShots";

/** Establish the steal before the runner breaks. Cut on release, then
 * show the runner racing the throw. The cut list is identical for both
 * rulings and contains no reference to the post-event snapshot. */
export function attemptShot(runner: AnimatedPlayer, ball: Vec3, batterSide: number) {
  const { phase, destination } = runner.attempt!;
  const [x, , z] = runner.position;
  const chest: Vec3 = [x, 1, z];
  if (phase < ATTEMPT.release) {
    // Look across the break from the side beyond the mound.
    const eye: Vec3 = destination === 2 ? [17, 8, 8] : [15, 9, -4];
    // The break from second runs toward the lens. Leave room on the
    // opposite edge for the pitcher to stride and release in portrait.
    const center = interpolate(chest, MOUND, destination === 3 ? 0.61 : 0.36);
    center[1] = 1;
    return follow(eye, center, Math.max(12, 1.11 * distanceXZ(chest, MOUND)));
  }
  // Stay with the throwing hand for the first 100 ms of ball flight.
  if (phase < ATTEMPT.throw + 0.02) {
    // From the far box a batter can hide the mitt right at receipt.
    // Shoot across the box from the batting side to separate the two.
    return follow(
      destination === 3 ? [batterSide * 7.35, 3.45, -8.9] : [batterSide * 10.2, 4.5, -7.1],
      [0, 1.12, -0.38],
      5.6,
    );
  }
  // Look across each basepath. From behind third the receiver's torso
  // hides the runner's leading limb at precisely the moment of the tag.
  const eye: Vec3 = destination === 2 ? [18, 6, 20.8] : [5.3, 5.1, 7.9];
  const mix = clamp01((phase - ATTEMPT.throw) / 0.14);
  // Begin on the closing lane so the lens never has to chase the throw
  // across the entire infield. Both runner and receiver stay in the crop.
  const middle = interpolate(chest, BASES[destination], runner.motion === "slide" ? 0.31 : 0.47);
  middle[1] = runner.motion === "slide" ? 0.74 : 1;
  const target = interpolate(
    middle,
    ball,
    0.07 * mix * clamp01((attemptCatch(destination) - phase) / 0.085),
  );
  return follow(eye, target, Math.max(4.84, 4.21 + distanceXZ(chest, BASES[destination]) * 1.44));
}
