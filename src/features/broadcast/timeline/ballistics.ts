import type { Vec3 } from "@feat/broadcast/field/geometry";
import { BALL_RADIUS, GRAVITY } from "@feat/broadcast/field/geometry";

import type { BallSegment } from "./types";

type Flight = Extract<BallSegment, { kind: "flight" }>;

const NO_BREAK: Vec3 = [0, 0, 0];

/** Free flight between two points in a fixed time; `spin` is extra constant acceleration. */
export const flight = (
  t0: number,
  t1: number,
  from: Vec3,
  to: Vec3,
  spin: Vec3 = NO_BREAK,
): Flight => ({
  t0,
  t1,
  kind: "flight",
  from,
  to,
  accel: [spin[0], spin[1] - GRAVITY, spin[2]],
});

export const flightVelocity = (seg: Flight, t: number): Vec3 => {
  const d = Math.max(1e-6, seg.t1 - seg.t0);
  const s = t - seg.t0;
  return [0, 1, 2].map(
    (i) => (seg.to[i] - seg.from[i]) / d - 0.5 * seg.accel[i] * d + seg.accel[i] * s,
  ) as unknown as Vec3;
};

export const flightPosition = (seg: Flight, t: number): Vec3 => {
  const d = Math.max(1e-6, seg.t1 - seg.t0);
  const s = Math.min(d, Math.max(0, t - seg.t0));
  return [0, 1, 2].map((i) => {
    const v0 = (seg.to[i] - seg.from[i]) / d - 0.5 * seg.accel[i] * d;
    return seg.from[i] + v0 * s + 0.5 * seg.accel[i] * s * s;
  }) as unknown as Vec3;
};

/** Where a flight has to end so that it passes `through.at` on the way. */
export const flightThrough = ({
  t0,
  t1,
  from,
  through,
  spin = NO_BREAK,
}: {
  t0: number;
  t1: number;
  from: Vec3;
  through: { t: number; at: Vec3 };
  spin?: Vec3;
}): Vec3 => {
  const { accel } = flight(t0, t1, from, from, spin);
  const [d, s] = [t1 - t0, through.t - t0];
  return [0, 1, 2].map(
    (i) => from[i] + ((through.at[i] - from[i] + 0.5 * accel[i] * s * (d - s)) * d) / s,
  ) as unknown as Vec3;
};

/** When a flight comes down to this height, or null if it is still above it at the end. */
export const flightReaches = (seg: Flight, height: number): number | null => {
  if (seg.to[1] >= height) return null;
  const fall = 0.5 * seg.accel[1];
  const [, rise] = flightVelocity(seg, seg.t0);
  const above = seg.from[1] - height;
  return seg.t0 + (-rise - Math.sqrt(rise * rise - 4 * fall * above)) / (2 * fall);
};

/**
 * Hops from the first landing to where the ball is picked up. Each hop is shorter and lower
 * than the last; horizontal speed only ever decreases.
 */
export const hops = (
  t0: number,
  t1: number,
  from: Vec3,
  to: Vec3,
  bounces: number,
): BallSegment[] => {
  const weights = Array.from({ length: bounces }, (_, i) => 0.62 ** i);
  const total = weights.reduce((a, b) => a + b, 0);
  const segments: BallSegment[] = [];
  let t = t0;
  let at = from;
  let covered = 0;
  weights.forEach((w, i) => {
    covered += w / total;
    // Time share grows slightly behind distance share, so the ball decelerates.
    const end = i === bounces - 1 ? t1 : t0 + (t1 - t0) * covered ** 1.18;
    const last = i === bounces - 1;
    const next: Vec3 = [
      from[0] + (to[0] - from[0]) * covered,
      last ? to[1] : BALL_RADIUS,
      from[2] + (to[2] - from[2]) * covered,
    ];
    segments.push(flight(t, end, at, next));
    t = end;
    at = next;
  });
  return segments;
};

/** Seconds a throw of this length spends in the air. */
export const throwTime = (metres: number, speed = 34): number => Math.max(0.28, metres / speed);
