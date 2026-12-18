import { RELEASE } from "./actionClock";
import { deliverySamples } from "./deliverySamples";
import { clamp01 } from "./field";
import type { Vec3 } from "./types";

export const DELIVERY = 0.58;

/** 120 Hz capture. Align the driving hand with the existing release clock.
 * Continue into the arm deceleration on the faster live-flight timebase. */
export function pitchMotionProgress(progress: number) {
  return progress <= RELEASE
    ? (progress / RELEASE) * DELIVERY
    : DELIVERY + ((progress - RELEASE) * (1 - DELIVERY)) / (0.52 - RELEASE);
}

export function easeBetween(t: number, start: number, end: number) {
  const u = clamp01((t - start) / (end - start));
  return u * u * (3 - 2 * u);
}

/** Hermite interpolation with shared time derivatives. A smoothstep per
 * sample would repeatedly stop the wrist, even in the acceleration phase. */
export function capture(progress: number) {
  const time = 314 + clamp01(progress / DELIVERY) * 132 + 222 * Math.max(0, progress - DELIVERY);
  let i = 1;
  const end = deliverySamples.length - 1;
  while (i < end && deliverySamples[i][0] < time) i++;
  const a = deliverySamples[Math.max(0, i - 2)],
    b = deliverySamples[i - 1],
    c = deliverySamples[i],
    d = deliverySamples[Math.min(end, i + 1)];
  const span = c[0] - b[0],
    t = clamp01((time - b[0]) / span),
    s = t * t * (3 - 2 * t);
  function value(column: number) {
    const start = ((c[column] - a[column]) * span) / (c[0] - a[0]);
    const finish = ((d[column] - b[column]) * span) / (d[0] - b[0]);
    return (
      (b[column] + (c[column] - b[column]) * s + t * (1 - t) * ((1 - t) * start - t * finish)) /
      1000
    );
  }
  const coil = easeBetween(progress, 0, 0.25);
  return {
    pelvis: value(1) * 0.56 * coil,
    shoulders: value(2) * 0.66 * coil,
    advance: value(3) * 1.27,
    windup: clamp01((value(4) + 0.4) / 0.56),
    stretch: clamp01((value(5) + 0.45) / 0.56),
    palm: [value(6), value(7), value(8)] as Vec3,
    elbow: [value(9), value(10), value(11)] as Vec3,
  };
}

export function deliveryOrigin(progress: number, motion = capture(progress)): Vec3 {
  const recovery = easeBetween(progress, 0.79, 1);
  return [0, 0.25, 18.44 - motion.advance * (1 - recovery)];
}

/** Retarget the capture to a common release. The model and visible ball
 * share this target, independent of the player mesh's scale and limb span. */
export function throwingPath(
  progress: number,
  sign: number,
  slot: number,
  motion = capture(progress),
): Vec3 {
  const [x, y, z] = motion.palm;
  const acceleration = easeBetween(progress, 0.51, 0.588);
  const turn = motion.shoulders;
  const origin = deliveryOrigin(progress, motion);
  const slotWeight = easeBetween(progress, 0.443, 0.566);
  return [
    sign * (0.17 * Math.cos(turn) + x * 0.69 + slot * slotWeight),
    1.61 + (0.69 + 0.13 * acceleration) * y + 0.036 * slotWeight - slot * slotWeight,
    origin[2] - 0.165 * Math.sin(turn) + (0.58 + 0.22 * acceleration) * z - 0.129 * acceleration,
  ];
}
