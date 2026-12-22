import type { Vec3 } from "@blipit/scene3d/field/geometry";
import { BALL_RADIUS } from "@blipit/scene3d/field/geometry";
import { jointsOf } from "@blipit/scene3d/motion";
import { toWorld } from "@blipit/scene3d/timeline/sampling";

import type { ActorDraft } from "./actorDraft";

/** Parts of a body that a pitch gets, between two joints, and metres from the middle to the outside. */
const PARTS = [
  ["thigh_l", "calf_l", 0.09],
  ["thigh_r", "calf_r", 0.09],
  ["calf_l", "foot_l", 0.06],
  ["calf_r", "foot_r", 0.06],
  ["upperarm_l", "lowerarm_l", 0.055],
  ["upperarm_r", "lowerarm_r", 0.055],
  ["lowerarm_l", "hand_l", 0.045],
  ["lowerarm_r", "hand_r", 0.045],
  ["pelvis", "neck_01", 0.16],
] as const;

export interface Plunk {
  t: number;
  /** Middle of the ball as it touches. */
  at: Vec3;
  /** Metres from there to where the ball would have passed. */
  off: number;
}

const between = (a: Vec3, b: Vec3, k: number): Vec3 => [
  a[0] + (b[0] - a[0]) * k,
  a[1] + (b[1] - a[1]) * k,
  a[2] + (b[2] - a[2]) * k,
];
const gapOf = (a: Vec3, b: Vec3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** The outside of the batter that a pitch comes nearest to, and when. */
export const nearestPart = (
  batter: ActorDraft,
  ballAt: (t: number) => Vec3,
  { from, to }: { from: number; to: number },
): Plunk => {
  let best: Plunk = { t: from, at: ballAt(from), off: Infinity };
  for (let t = from; t <= to; t += 0.002) {
    const ball = ballAt(t);
    const { pose, root } = batter.frame(t);
    const joints = jointsOf(pose);
    for (const [a, b, radius] of PARTS) {
      const [start, end] = [a, b].map((bone) => toWorld(root, batter.scale, joints[bone]));
      const long = gapOf(start, end);
      const along = [0, 1, 2].reduce(
        (sum, i) => sum + (ball[i] - start[i]) * (end[i] - start[i]),
        0,
      );
      const middle = between(start, end, Math.max(0, Math.min(1, along / (long * long))));
      const gap = gapOf(ball, middle);
      const off = Math.max(0, gap - radius - BALL_RADIUS);
      if (off < best.off) best = { t, at: between(ball, middle, off / Math.max(gap, 1e-6)), off };
    }
  }
  return best;
};
