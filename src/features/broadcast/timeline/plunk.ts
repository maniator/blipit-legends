import type { Vec3 } from "@feat/broadcast/field/geometry";
import { BALL_RADIUS } from "@feat/broadcast/field/geometry";
import { jointsOf } from "@feat/broadcast/motion";

import type { ActorDraft } from "./actorDraft";
import { toWorld } from "./sampling";

/** Where a pitch got someone. The shin starts at the knee. */
export type PlunkedPart = "arm" | "trunk" | "thigh" | "shin";

/** Parts of a body that a pitch gets, between two joints, and metres from the middle to the outside. */
const PARTS = [
  ["thigh_l", "calf_l", 0.09, "thigh"],
  ["thigh_r", "calf_r", 0.09, "thigh"],
  ["calf_l", "foot_l", 0.06, "shin"],
  ["calf_r", "foot_r", 0.06, "shin"],
  ["upperarm_l", "lowerarm_l", 0.055, "arm"],
  ["upperarm_r", "lowerarm_r", 0.055, "arm"],
  ["lowerarm_l", "hand_l", 0.045, "arm"],
  ["lowerarm_r", "hand_r", 0.045, "arm"],
  ["pelvis", "neck_01", 0.16, "trunk"],
] as const;

/** How far down the thigh a ball hits the knee instead. */
const KNEE = 0.75;

export interface Plunk {
  t: number;
  /** Middle of the ball as it touches. */
  at: Vec3;
  /** Metres from there to where the ball would have passed. */
  off: number;
  part: PlunkedPart;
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
  let best: Plunk = { t: from, at: ballAt(from), off: Infinity, part: "trunk" };
  for (let t = from; t <= to; t += 0.002) {
    const ball = ballAt(t);
    const { pose, root } = batter.frame(t);
    const joints = jointsOf(pose);
    for (const [a, b, radius, part] of PARTS) {
      const [start, end] = [a, b].map((bone) => toWorld(root, batter.scale, joints[bone]));
      const long = gapOf(start, end);
      const along = [0, 1, 2].reduce(
        (sum, i) => sum + (ball[i] - start[i]) * (end[i] - start[i]),
        0,
      );
      const k = Math.max(0, Math.min(1, along / (long * long)));
      const middle = between(start, end, k);
      const gap = gapOf(ball, middle);
      const off = Math.max(0, gap - radius - BALL_RADIUS);
      if (off < best.off)
        best = {
          t,
          at: between(ball, middle, off / Math.max(gap, 1e-6)),
          off,
          part: part === "thigh" && k > KNEE ? "shin" : part,
        };
    }
  }
  return best;
};
