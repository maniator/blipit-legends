import type { Vec3 } from "@feat/broadcast/field/geometry";
import { blendArms } from "@feat/broadcast/motion";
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
  for (const key of ["pelvis", "footL", "footR"] as const) out[key] = mixTuple(a[key], b[key], k);
  for (const key of ANGLES) out[key] = mixAngles(a[key], b[key], k);
  for (const key of ["kneeL", "kneeR"] as const) out[key] = mixDirection(a[key], b[key], k);
  out.footRotL = mixAngles(a.footRotL, b.footRotL, k);
  out.footRotR = mixAngles(a.footRotR, b.footRotR, k);
  out.gripL = mix(a.gripL, b.gripL, k);
  out.gripR = mix(a.gripR, b.gripR, k);
  return blendArms({ a, b, body: out }, k);
};

export const raisePose = (pose: BodyPose, y: number): BodyPose => {
  const out = { ...pose };
  for (const key of POINTS) out[key] = [pose[key][0], pose[key][1] + y, pose[key][2]];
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
