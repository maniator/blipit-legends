import { relative } from "./defensiveStance";
import { clamp01 } from "./field";
import type { AnimatedPlayer } from "./types";

// The jump peaks as the drive clears the wall. On the home-run clock
// 0.024 before clearance and 0.008 after it each span about 0.36 sec.
export const trackLift = (phase: number) =>
  0.62 * Math.max(0, 1 - ((phase - 0.5) / (phase < 0.5 ? 0.35 : 0.25)) ** 2);

export function challengeAtWall(actor: AnimatedPlayer, p: number) {
  if (p < 0.636 || p > 0.686) return;
  const phase = 0.5 + (p - 0.67) / (p < 0.67 ? 0.068 : 0.032);
  const reach = clamp01((phase - 0.13) / 0.31) * clamp01((0.84 - phase) / 0.28);
  const load = Math.max(0, 1 - Math.abs(phase - 0.15) / 0.15);
  const land = Math.max(0, 1 - Math.abs(phase - 0.85) / 0.15);
  const hip = trackLift(phase) - 0.17 * load - 0.21 * land;
  const sign = actor.handedness === "L" ? -1 : 1;
  actor.motion = "jump";
  actor.motionProgress = phase;
  actor.hands = {
    glove: relative(actor.position, actor.heading, {
      height: 1.1 + hip + 0.94 * reach,
      left: sign * (0.26 + 0.07 * reach),
      forward: 0.22,
    }),
    throwing: relative(actor.position, actor.heading, {
      height: 0.92 + hip + 0.2 * reach,
      left: -sign * (0.26 + 0.25 * reach),
      forward: 0.18 - 0.28 * reach,
    }),
  };
}
