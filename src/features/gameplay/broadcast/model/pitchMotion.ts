import { PITCH_CONTACT, RELEASE } from "./actionClock";
import type { VisualAppearance } from "./appearance";
import { deliverySamples } from "./deliverySamples";
import { clamp01, interpolate, MOUND, moundHeight } from "./field";
import type { Vec3 } from "./types";

// The two palms share a single socket through the gather. They move
// independently from the break until the return reaches the pitcher.
export const GATHER = 0.236;
export const DELIVERY = 0.58;
export const LANDING = 0.806;
export const READY = 0.84;

/** 120 Hz capture. Align the driving hand with the existing release clock.
 * Continue into the arm deceleration on the faster live-flight timebase. */
export function pitchMotionProgress(progress: number, loadDelay = 0) {
  if (progress <= RELEASE) {
    const phase = (progress / RELEASE) * DELIVERY;
    // A longer set shortens the lift. Ease back onto the common drive
    // before foot plant so neither release nor the live ball moves.
    const gather = easeBetween(phase, 0, 0.15) * (1 - easeBetween(phase, 0.19, 0.47));
    return phase - loadDelay * gather;
  }
  if (progress <= PITCH_CONTACT)
    return DELIVERY + ((progress - RELEASE) * (LANDING - DELIVERY)) / (PITCH_CONTACT - RELEASE);
  // Let the rear foot take weight before either foot retreats. On a
  // live ball the pitcher holds his fielding stance until late in the play.
  if (progress < 0.45)
    return LANDING + (READY - LANDING) * clamp01((progress - PITCH_CONTACT) / 0.09);
  return READY + (1 - READY) * clamp01((progress - 0.45) / 0.43);
}

export function easeBetween(t: number, start: number, end: number) {
  const u = clamp01((t - start) / (end - start));
  return u * u * (3 - 2 * u);
}

/** Hermite interpolation with shared time derivatives. A smoothstep per
 * sample would repeatedly stop the wrist, even in the acceleration phase. */
function markers(time: number) {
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
  return (column: number) => {
    const start = ((c[column] - a[column]) * span) / (c[0] - a[0]);
    const finish = ((d[column] - b[column]) * span) / (d[0] - b[0]);
    return (
      (b[column] + (c[column] - b[column]) * s + t * (1 - t) * ((1 - t) * start - t * finish)) /
      1000
    );
  };
}

export function capture(progress: number) {
  const time = 314 + clamp01(progress / DELIVERY) * 132 + 222 * Math.max(0, progress - DELIVERY);
  const value = markers(time);
  const coil = easeBetween(progress, 0, 0.25);
  // When retargeted to the shorter stride, the pelvis and shirt peaked
  // almost together. Let the belt lead and retain the upper-body coil as
  // the stride foot lands. Rejoin the unmodified capture by release.
  const drive = easeBetween(progress, 0.31, 0.476);
  const load = drive * (1 - easeBetween(progress, 0.476, DELIVERY));
  const lead = drive * (1 - easeBetween(progress, 0.51, DELIVERY));
  const hip = lead ? markers(time + 5 * lead) : value;
  const chest = load ? markers(time - 7 * load) : value;
  return {
    pelvis: hip(1) * 0.56 * coil,
    shoulders: chest(2) * (0.66 + 0.115 * load) * coil,
    advance: value(3) * 1.27,
    windup: clamp01((value(4) + 0.4) / 0.56),
    stretch: clamp01((value(5) + 0.45) / 0.56),
    palm: [value(6), value(7), value(8)] as Vec3,
    elbow: [value(9), value(10), value(11)] as Vec3,
  };
}

export function deliveryOrigin(progress: number, motion = capture(progress)): Vec3 {
  // Transfer onto the front hip and carry through the end of the capture.
  // Keep the same root for a fielder's first step and a pitcher's recovery.
  const advance =
    motion.advance +
    0.1 * easeBetween(progress, 0.4, 0.61) +
    0.12 * easeBetween(progress, DELIVERY, 0.769);
  const recovery = easeBetween(progress, READY, 0.995);
  const z = MOUND[2] - advance * (1 - recovery);
  return [MOUND[0], moundHeight(MOUND[0], z), z];
}

interface ArmPath {
  sign: number;
  slot: number;
  build: VisualAppearance;
  motion?: ReturnType<typeof capture>;
}

/** Fit the arm slot to the same shoulder height and reach as the visible
 * rig. Both the palm and the initial flight use this exact release. */
export function throwingPath(
  progress: number,
  { sign, slot, build, motion = capture(progress) }: ArmPath,
): Vec3 {
  const [x, y, z] = motion.palm;
  const acceleration = easeBetween(progress, 0.51, 0.588);
  const turn = motion.shoulders;
  const origin = deliveryOrigin(progress, motion);
  const slotWeight = easeBetween(progress, 0.443, 0.566);
  // Lead the rotating chest with the elbow, leaving room for the ball
  // outside the ear until acceleration. Remove the offset before release.
  const load = easeBetween(progress, 0.45, 0.495) * (1 - easeBetween(progress, 0.535, 0.573));
  const measured: Vec3 = [
    sign *
      build.width *
      (0.17 * Math.cos(turn) + 0.19 * load + x * (0.69 - 0.115 * acceleration) + slot * slotWeight),
    1.61 +
      (0.69 + 0.13 * acceleration) * y +
      (0.036 - slot + (build.height - 1.06) * 1.27) * slotWeight,
    origin[2] +
      build.depth *
        (-0.165 * Math.sin(turn) + (0.58 + 0.46 * acceleration) * z - 0.308 * acceleration),
  ];
  if (progress >= 0.53) return measured;
  // Keep the forearm folded in front of the shirt as the elbow drops.
  // Bring both up together as the chest turns, then follow the captured
  // external rotation and acceleration through the original release.
  const trail = easeBetween(progress, 0.26, 0.444);
  const lift = easeBetween(progress, 0.362, 0.527);
  const across = 0.118 + 0.53 * trail - 0.1 * lift;
  const front = 0.447 - 0.301 * easeBetween(progress, 0.331, 0.51);
  const drive = easeBetween(progress, 0.34, 0.535);
  const captured = easeBetween(progress, 0.468, 0.53);
  const low: Vec3 = [
    sign * (build.width * (across * Math.cos(turn) - front * Math.sin(turn)) + 0.036 * (1 - drive)),
    1.407 +
      (build.height - 1.06) * 1.27 +
      0.105 * (1 - easeBetween(progress, 0.26, 0.348)) +
      0.49 * lift -
      0.13 * drive,
    origin[2] + build.depth * (-across * Math.sin(turn) - front * Math.cos(turn)),
  ];
  return interpolate(low, measured, captured);
}
