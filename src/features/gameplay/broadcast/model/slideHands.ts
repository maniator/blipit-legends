import { appearanceForId } from "./appearance";
import { waypoint } from "./battery";
import { type Assignment, relative, stance } from "./defensiveStance";
import { clamp01 } from "./field";
import type { HandTargets } from "./types";

/** Carry the pocket clear of the extended knee. Use the trailing arm
 * to absorb the landing, then bring both hands back above the waist. */
export function slideHands(a: Assignment, hands: HandTargets, phase: number) {
  const { plant, facing, sign } = stance(a);
  const local = (height: number, forward: number, left: number) =>
    relative(plant, facing, { height, forward, left: sign * left });
  // Match the distance from the hand socket to the skinned fingers.
  const brace = local(0.0675 * appearanceForId(a.player.id).height, 0.05, -0.28);
  hands.brace = clamp01((phase - 0.27) / 0.21) * (1 - clamp01((phase - 0.61) / 0.13));
  hands.throwing = waypoint(phase, [
    [0, local(0.93, 0.15, -0.27)],
    [0.23, local(0.62, 0.03, -0.33)],
    [0.48, brace],
    [0.61, brace],
    [0.69, local(0.265, 0.2, -0.445)],
    [0.78, local(0.58, 0.455, -0.49)],
    [0.89, local(0.86, 0.43, -0.34)],
    [1, local(1.05, 0.31, -0.15)],
  ]);
  return waypoint(phase, [
    [0, local(1.05, 0.26, 0.24)],
    [0.23, local(0.75, 0.34, 0.32)],
    [0.5, a.pocket],
    [0.58, local(0.54, 0.29, 0.31)],
    [0.69, local(0.74, 0.31, 0.27)],
    [0.78, local(1.02, 0.45, 0.22)],
    [1, local(1.3, 0.35, 0.16)],
  ]);
}
