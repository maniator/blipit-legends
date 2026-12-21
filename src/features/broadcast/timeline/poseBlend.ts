import type { Vec3 } from "@feat/broadcast/field/geometry";
import type { BodyPose } from "@feat/broadcast/motion/types";

const mix = (a: number, b: number, k: number): number => a + (b - a) * k;

const mixTuple = <T extends readonly number[]>(a: T, b: T, k: number): T =>
  a.map((v, i) => mix(v, b[i], k)) as unknown as T;

const mixAngles = <T extends readonly number[]>(a: T, b: T, k: number): T =>
  a.map((v, i) => {
    const d = Math.atan2(Math.sin(b[i] - v), Math.cos(b[i] - v));
    return v + d * k;
  }) as unknown as T;

const mixDirection = (a: Vec3, b: Vec3, k: number): Vec3 => {
  const v = mixTuple(a, b, k);
  const n = Math.hypot(v[0], v[1], v[2]);
  return n < 1e-4 ? b : ([v[0] / n, v[1] / n, v[2] / n] as const);
};

const POINTS = ["pelvis", "handL", "handR", "footL", "footR"] as const;
const ANGLES = ["pelvisRot", "chestRot", "headRot"] as const;
const DIRECTIONS = [
  "handDirL",
  "handDirR",
  "palmL",
  "palmR",
  "elbowL",
  "elbowR",
  "kneeL",
  "kneeR",
] as const;

/** Blends two goal poses; `k` = 0 is all `a`, 1 is all `b`. */
export const blendPoses = (a: BodyPose, b: BodyPose, k: number): BodyPose => {
  if (k <= 0) return a;
  if (k >= 1) return b;
  const out = { ...b };
  for (const key of POINTS) out[key] = mixTuple(a[key], b[key], k);
  for (const key of ANGLES) out[key] = mixAngles(a[key], b[key], k);
  for (const key of DIRECTIONS) out[key] = mixDirection(a[key], b[key], k);
  out.footRotL = mixAngles(a.footRotL, b.footRotL, k);
  out.footRotR = mixAngles(a.footRotR, b.footRotR, k);
  out.gripL = mix(a.gripL, b.gripL, k);
  out.gripR = mix(a.gripR, b.gripR, k);
  out.batDir = a.batDir && b.batDir ? mixDirection(a.batDir, b.batDir, k) : b.batDir;
  return out;
};

/** Turns a pose about the origin and then shifts it over the ground. */
export const movePose = (pose: BodyPose, x: number, z: number, yaw: number): BodyPose => {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const spin = (v: Vec3): Vec3 => [v[0] * c + v[2] * s, v[1], v[2] * c - v[0] * s];
  const out = { ...pose };
  for (const key of POINTS) {
    const p = spin(pose[key]);
    out[key] = [p[0] + x, p[1], p[2] + z];
  }
  for (const key of DIRECTIONS) out[key] = spin(pose[key]);
  const [pelvisYaw, pitch, roll] = pose.pelvisRot;
  out.pelvisRot = [pelvisYaw + yaw, pitch, roll];
  out.footRotL = [pose.footRotL[0] + yaw, pose.footRotL[1]];
  out.footRotR = [pose.footRotR[0] + yaw, pose.footRotR[1]];
  out.batDir = pose.batDir && spin(pose.batDir);
  return out;
};

interface WristGoal {
  /** Point the ball must occupy, in the actor's frame. */
  point: Vec3;
  /** Wrist-to-ball distance along the hand. */
  length: number;
  weight: number;
}

/** Longest believable shoulder-to-wrist reach, a little short of full extension. */
const ARM = 0.56;

/**
 * Moves one wrist so the ball lands in the hand. When the point is beyond arm's reach the
 * body leans and shifts toward it instead of stretching the arm.
 */
export const withWrist = (pose: BodyPose, side: "L" | "R", goal: WristGoal): BodyPose => {
  const { point, length, weight } = goal;
  const sign = side === "L" ? 1 : -1;
  const [yaw] = pose.pelvisRot;
  const facing = yaw + pose.chestRot[0];
  const lean = pose.pelvisRot[1] + pose.chestRot[1];
  const shoulder: Vec3 = [
    pose.pelvis[0] + Math.sin(facing) * Math.sin(lean) * 0.48 + Math.cos(facing) * 0.19 * sign,
    pose.pelvis[1] + 0.48 * Math.cos(lean),
    pose.pelvis[2] + Math.cos(facing) * Math.sin(lean) * 0.48 - Math.sin(facing) * 0.19 * sign,
  ];
  const d: Vec3 = [point[0] - shoulder[0], point[1] - shoulder[1], point[2] - shoulder[2]];
  const far = Math.max(1e-4, Math.hypot(d[0], d[1], d[2]));
  const dir: Vec3 = [d[0] / far, d[1] / far, d[2] / far];
  const wrist: Vec3 = [
    point[0] - dir[0] * length,
    point[1] - dir[1] * length,
    point[2] - dir[2] * length,
  ];
  const short = Math.max(0, far - length - ARM) * weight;
  const pelvis: Vec3 = [
    pose.pelvis[0] + dir[0] * short,
    Math.max(0.32, pose.pelvis[1] + dir[1] * short),
    pose.pelvis[2] + dir[2] * short,
  ];
  const hand = side === "L" ? "handL" : "handR";
  const handDir = side === "L" ? "handDirL" : "handDirR";
  return {
    ...pose,
    pelvis,
    [hand]: mixTuple(pose[hand], wrist, weight),
    [handDir]: mixDirection(pose[handDir], dir, weight),
  };
};
