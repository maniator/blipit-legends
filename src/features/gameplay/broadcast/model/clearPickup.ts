import { type Assignment, stance } from "./defensiveStance";
import { BASES, distanceXZ, headingTo } from "./field";
import { directionPoint } from "./pose";
import type { AnimatedPlayer } from "./types";

/** Let a forced runner arc past the infielder's pickup. Use the fixed
 * plant, not the moving glove, so a seek or a frame drop can't
 * redirect the runner mid-step. Preserve progress toward the bag. */
export function clearPickup(runner: AnimatedPlayer, collector: Assignment) {
  if (runner.motion !== "run" || !runner.base || collector.motion !== "field") return;
  const start = BASES[runner.base];
  const end = BASES[runner.base + 1];
  const heading = headingTo(start, end);
  const x = Math.sin(heading);
  const z = Math.cos(heading);
  const { plant } = stance(collector);
  const dx = plant[0] - start[0];
  const dz = plant[2] - start[2];
  const across = dx * z - dz * x;
  const clearance = 1.16 - Math.abs(across);
  if (clearance <= 0) return;

  // Leave the break from the lead and the pivot at the bag alone.
  const along = dx * x + dz * z;
  const span = Math.min(5, along - 6, distanceXZ(start, end) - along);
  const [rx, , rz] = runner.position;
  const delta = (rx - plant[0]) * x + (rz - plant[2]) * z;
  if (span < 3 || Math.abs(delta) >= span) return;
  const amplitude = (across < 0 ? 1 : -1) * clearance * 0.5;
  const angle = (Math.PI * delta) / span;
  const offset = amplitude * (1 + Math.cos(angle));
  runner.position[0] += z * offset;
  runner.position[2] -= x * offset;
  // Face along the tangent so the player runs around the pickup.
  runner.heading = heading - Math.atan((amplitude * Math.PI * Math.sin(angle)) / span);
  runner.facing = directionPoint(runner);
}
