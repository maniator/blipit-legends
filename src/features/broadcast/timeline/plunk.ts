import type { Vec3 } from "@blipit/scene3d/field/geometry";
import { BALL_RADIUS } from "@blipit/scene3d/field/geometry";
import { jointsOf } from "@blipit/scene3d/motion";
import { toWorld } from "@blipit/scene3d/timeline/sampling";

import type { ActorDraft } from "./actorDraft";

/** Where a pitch got someone. The shin starts at the knee, and the shoulder belongs to the arm. */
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

/** The same joint of the other arm or leg. */
const OTHER_SIDE = {
  calf_l: "calf_r",
  calf_r: "calf_l",
  foot_l: "foot_r",
  foot_r: "foot_l",
  lowerarm_l: "lowerarm_r",
  lowerarm_r: "lowerarm_l",
  hand_l: "hand_r",
  hand_r: "hand_l",
  neck_01: "neck_01",
} as const;

/** How far down the thigh a ball hits the knee instead. */
const KNEE = 0.75;
/** How far up the back it hits the shoulder. */
const SHOULDER = 0.7;

export interface Plunk {
  t: number;
  /** Middle of the ball as it touches. */
  at: Vec3;
  /** Metres from there to where the ball would have passed. */
  off: number;
  part: PlunkedPart;
  /** Whether it is the arm or the leg away from the mound. */
  back: boolean;
}

/**
 * Metres closer that a part farther along the way has to be. A ball that would only just clear the
 * front leg doesn't go round it to get the back one.
 */
const FIRST_COMES = 0.16;

const partAt = (part: PlunkedPart, k: number): PlunkedPart => {
  if (part === "thigh" && k > KNEE) return "shin";
  return part === "trunk" && k > SHOULDER ? "arm" : part;
};

const between = (a: Vec3, b: Vec3, k: number): Vec3 => [
  a[0] + (b[0] - a[0]) * k,
  a[1] + (b[1] - a[1]) * k,
  a[2] + (b[2] - a[2]) * k,
];
const gapOf = (a: Vec3, b: Vec3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** When a pitch is as far on its way as `at`, for one that is at `ball` now. */
const levelWith = (at: Vec3, ballAt: (t: number) => Vec3, t: number): number => {
  const step = 0.002;
  const [, , z] = ballAt(t);
  return t + ((at[2] - z) / (ballAt(t + step)[2] - z)) * step;
};

/** The outside of the batter that a pitch gets to first, or else comes nearest to, and when. */
export const nearestPart = (
  batter: ActorDraft,
  ballAt: (t: number) => Vec3,
  { from, to }: { from: number; to: number },
): Plunk => {
  const nearest = new Map<(typeof PARTS)[number], Plunk & { cost: number }>();
  for (let t = from; t <= to; t += 0.002) {
    const ball = ballAt(t);
    const { pose, root } = batter.frame(t);
    const joints = jointsOf(pose);
    const place = (bone: keyof typeof joints): Vec3 => toWorld(root, batter.scale, joints[bone]);
    for (const limb of PARTS) {
      const [a, b, radius, part] = limb;
      const [start, end] = [place(a), place(b)];
      const long = gapOf(start, end);
      const along = [0, 1, 2].reduce(
        (sum, i) => sum + (ball[i] - start[i]) * (end[i] - start[i]),
        0,
      );
      const k = Math.max(0, Math.min(1, along / (long * long)));
      const middle = between(start, end, k);
      const middles = gapOf(ball, middle);
      // Below zero the ball would be inside: what counts is when it got to the outside.
      const gap = Math.max(0, middles - radius - BALL_RADIUS);
      const at = between(ball, middle, gap / Math.max(middles, 1e-6));
      // It may be drawn a little farther inside than it was, but hardly higher or lower.
      const cost = gap + Math.abs(at[1] - ball[1]);
      if (cost >= (nearest.get(limb)?.cost ?? Infinity)) continue;
      const other = place(OTHER_SIDE[b]);
      nearest.set(limb, {
        t,
        at,
        off: gap,
        cost,
        part: partAt(part, k),
        back: part !== "trunk" && place(b)[2] > other[2],
      });
    }
  }
  const all = [...nearest.values()];
  const least = Math.min(...all.map(({ cost }) => cost));
  const [first] = all
    .filter(({ cost }) => cost <= least + FIRST_COMES)
    .sort((a, b) => a.t - b.t || a.cost - b.cost);
  // Drawn aside, not ahead: a pitch keeps its pace to the end.
  return { ...first, t: levelWith(first.at, ballAt, first.t) };
};
