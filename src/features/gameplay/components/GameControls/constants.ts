import {
  BROADCAST_FAST_PACE_MS,
  BROADCAST_REALISTIC_PACE_MS,
  BROADCAST_SLOW_PACE_MS,
} from "@feat/gameplay/broadcast/pacingConstants";

export const SPEED_SLOW = 1200;
export const SPEED_NORMAL = 700;
export const SPEED_FAST = 150;
export const SPEED_INSTANT = 0;

/** Ordered from slowest (index 0) to fastest (index 3). */
export const SPEED_STEPS = [SPEED_SLOW, SPEED_NORMAL, SPEED_FAST, SPEED_INSTANT] as const;

/** Human-readable labels matching SPEED_STEPS by index. */
export const SPEED_STEP_LABELS = ["Slow", "Normal", "Fast", "Instant"] as const;

/** Presentation-paced intervals, selected only while watching in 3D.
 * The same four control positions remain valid in both viewing modes. */
export const SPEED_BROADCAST_SLOW = BROADCAST_SLOW_PACE_MS;
export const SPEED_BROADCAST_NORMAL = BROADCAST_REALISTIC_PACE_MS;
export const SPEED_BROADCAST_FAST = BROADCAST_FAST_PACE_MS;
export const BROADCAST_SPEED_STEPS = [
  SPEED_BROADCAST_SLOW,
  SPEED_BROADCAST_NORMAL,
  SPEED_BROADCAST_FAST,
  SPEED_INSTANT,
] as const;

export const BROADCAST_SPEED_STEP_LABELS = [
  "Slow",
  "Realistic Broadcast",
  "Fast",
  "Instant",
] as const;
