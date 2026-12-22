import type { Vec3 } from "@feat/broadcast/field/geometry";

import { solePoint } from "./reach";
import { CLIPS, GAITS, isLocomotion } from "./registry";
import { getMotionInfo, sampleMotion } from "./sample";
import { REST_SKELETON } from "./skeleton";
import { jointPositions, solvePose } from "./solver";
import type { BodyPose, MotionName, MotionParams, Quat } from "./types";
import { length, sub } from "./vec";

/** Helpers for tests only: play a motion and look at it the way a viewer would. */
export const ALL_MOTIONS = [...Object.keys(CLIPS), ...Object.keys(GAITS)] as MotionName[];

export interface Moment {
  t: number;
  pose: BodyPose;
  joints: ReturnType<typeof jointPositions>;
  rotations: ReturnType<typeof solvePose>["rotations"];
}

export const paramsAt = (name: MotionName, t: number, params: MotionParams): MotionParams => {
  if (!isLocomotion(name)) return params;
  const speed = params.speed ?? GAITS[name].speed;
  return { ...params, speed, travelled: speed * t };
};

export const momentOf = (name: MotionName, t: number, params: MotionParams): Moment => {
  const pose = sampleMotion(name, t, paramsAt(name, t, params));
  const solved = solvePose(pose, REST_SKELETON);
  return {
    t,
    pose,
    joints: jointPositions(solved, REST_SKELETON),
    rotations: solved.rotations,
  };
};

export const play = (name: MotionName, params: MotionParams, rate = 120): Moment[] => {
  const { duration } = getMotionInfo(name);
  const count = Math.floor(duration * rate);
  return Array.from({ length: count + 1 }, (_, i) => momentOf(name, i / rate, params));
};

export const distance = (a: Vec3, b: Vec3): number => length(sub(a, b));

export const angleBetween = (a: Quat, b: Quat): number =>
  2 * Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3])));

/** Largest horizontal movement of a foot over any stretch in which it stays on the ground. */
export const footDrift = (moments: readonly Moment[], side: "l" | "r", speed = 0): number => {
  let start: Vec3 | null = null;
  let worst = 0;
  for (const { t, pose } of moments) {
    const [x, y, z] = solePoint(pose, side);
    if (y > 0.001) {
      start = null;
      continue;
    }
    const world: Vec3 = [x, 0, z + speed * t];
    start ??= world;
    worst = Math.max(worst, distance(start, world));
  }
  return worst;
};
