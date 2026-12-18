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

/** Follow the short arc even when a turn crosses ±π. Interpolating two
 * facing points can spin through 180 degrees on a single frame. */
export function turn(
  actor: AnimatedPlayer,
  from: number,
  to: number,
  progress: number,
): AnimatedPlayer {
  const t = clamp01(progress);
  const delta = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  const heading = from + delta * t * t * (3 - 2 * t);
  return { ...actor, heading, facing: directionPoint({ ...actor, heading }) };
}

/** Integrate linear acceleration and braking, normalized to cover the
 * original distance in the same time. The endpoints stay authoritative. */
export function stepDistance(progress: number, start: number, stop = start) {
  const t = clamp01(progress);
  if (t === 0 || t === 1) return t;
  const total = 1 - (start + stop) / 2;
  if (t < start) return (t * t) / (2 * start * total);
  if (1 - t < stop) return 1 - (1 - t) ** 2 / (2 * stop * total);
  return (t - start / 2) / total;
}
