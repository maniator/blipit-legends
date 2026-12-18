import { clamp01, headingTo } from "./field";
import type { AnimatedPlayer, BroadcastPlayer, HandTargets, PlayerMotion, Vec3 } from "./types";

export const directionPoint = ({ position, heading }: BroadcastPlayer): Vec3 => [
  position[0] + Math.sin(heading),
  position[1],
  position[2] + Math.cos(heading),
];

interface PoseOptions {
  motion?: PlayerMotion;
  hands?: HandTargets;
  motionProgress?: number;
  position?: Vec3;
  facing?: Vec3;
}

export function pose(
  player: BroadcastPlayer,
  {
    hands,
    motion = "idle",
    motionProgress = 0,
    position = player.position,
    facing = directionPoint(player),
  }: PoseOptions = {},
): AnimatedPlayer {
  return {
    ...player,
    position,
    facing,
    heading: headingTo(position, facing),
    motion,
    hands,
    motionProgress: clamp01(motionProgress),
  };
}

/** One complete gait cycle advances two steps. The clip loops three times
 * for running and twice for walking, so wrap phase by distance, not time. */
export function stride(from: Vec3, to: Vec3, walk = false) {
  const metres = Math.hypot(to[0] - from[0], to[2] - from[2]);
  return (metres / (walk ? 2.95 : 9.15)) % 1;
}
