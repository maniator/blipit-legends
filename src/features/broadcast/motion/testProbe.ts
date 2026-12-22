import type { Vec3 } from "@feat/broadcast/field/geometry";

import { solePoint } from "./reach";
import { CLIPS, GAITS, isLocomotion } from "./registry";
import { getMotionInfo, sampleMotion } from "./sample";
import { REST_SKELETON } from "./skeleton";
import { footTurn, jointPositions, solvePose, solveTorso } from "./solver";
import type { BodyPose, MotionName, MotionParams, Quat } from "./types";
import {
  alignFrame,
  clamp,
  conjugate,
  cross,
  dot,
  length,
  multiply,
  normalize,
  reject,
  rotate,
  sub,
} from "./vec";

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

/** How a leg is bent, in degrees, the way a physiotherapist would measure it. */
export interface LegBends {
  /** Thigh forward of the trunk; negative behind it. */
  hipFlexion: number;
  /** Thigh out to the side; negative across the other leg. */
  hipSpread: number;
  /** Thigh turned outward about its own length, toes out; negative inward. */
  hipTwist: number;
  /** 0 with a straight leg. */
  knee: number;
  /** Toes up toward the shin; negative pointed. */
  ankle: number;
  /** Foot turned outward from the way the knee points. */
  footTwist: number;
  /** Sole turned toward the other foot; negative away from it. */
  footTilt: number;
}

const DEGREES = 180 / Math.PI;
const turnAbout = (axis: Vec3, from: Vec3, to: Vec3): number => {
  const [a, b] = [normalize(reject(from, axis)), normalize(reject(to, axis))];
  return Math.atan2(dot(cross(a, b), axis), dot(a, b)) * DEGREES;
};

/** Both legs of a pose are measured one after the other, and solving it is most of the work. */
let latest: { pose: BodyPose; solved: ReturnType<typeof solvePose>; joints: Moment["joints"] };
const solvedOnce = (pose: BodyPose): typeof latest => {
  if (latest?.pose !== pose) {
    const solved = solvePose(pose, REST_SKELETON);
    latest = { pose, solved, joints: jointPositions(solved, REST_SKELETON) };
  }
  return latest;
};

export const legBends = (pose: BodyPose, side: "l" | "r"): LegBends => {
  const { solved, joints } = solvedOnce(pose);
  const out = side === "l" ? 1 : -1;
  const pelvis = solved.rotations.pelvis;
  const [hip, knee, ankle] = [
    joints[`thigh_${side}`],
    joints[`calf_${side}`],
    joints[`foot_${side}`],
  ];
  const thigh = rotate(conjugate(pelvis), normalize(sub(knee, hip)));
  const shin = rotate(conjugate(pelvis), normalize(sub(ankle, knee)));
  const foot = multiply(conjugate(pelvis), footTurn(pose, side, REST_SKELETON));
  const toes = rotate(foot, [0, 0, 1]);
  // The way the kneecap would face had the hip only swung there, without twisting. Measured from a
  // thigh halfway up, so that neither a crouch nor a long stride is far from it.
  const half = 60 / DEGREES;
  const level: Vec3 = [0, -Math.cos(half), Math.sin(half)];
  const swing = alignFrame(level, cross(level, thigh), thigh, cross(level, thigh));
  const untwisted = rotate(swing, [0, Math.sin(half), Math.cos(half)]);
  const kneecap = normalize(reject(sub([0, 0, 0], shin), thigh));
  const bent = Math.acos(clamp(dot(thigh, shin), -1, 1)) * DEGREES;
  // Along a shin the kneecap's side is the front.
  const front = bent > 8 ? normalize(reject(thigh, shin)) : normalize(reject(untwisted, shin));
  const pointed = Math.asin(clamp(dot(toes, shin), -1, 1)) * DEGREES;
  return {
    hipFlexion: Math.atan2(thigh[2], -thigh[1]) * DEGREES,
    hipSpread: Math.asin(clamp(thigh[0] * out, -1, 1)) * DEGREES,
    // A leg this straight has no kneecap to go by.
    hipTwist: bent > 20 ? -out * turnAbout(thigh, untwisted, kneecap) : 0,
    knee: bent,
    ankle: -pointed,
    // Toes in line with the shin point no way at all.
    footTwist: Math.abs(pointed) > 65 ? 0 : -out * turnAbout(shin, front, toes),
    footTilt: Math.asin(clamp(dot(rotate(foot, [1, 0, 0]), shin), -1, 1)) * out * DEGREES,
  };
};

/** Half the width and depth of a slim chest, metres. */
const CHEST = [0.155, 0.115] as const;
/** Chest heights between which an arm may lie against the trunk, from the third spine bone. */
const TRUNK = [-0.15, 0.3] as const;

/**
 * How near a forearm and hand come to the middle of the trunk: 1 touches a slim chest, 0 runs
 * right through the spine. Infinity while the arm is above or below it.
 */
export const armOutside = (pose: BodyPose, side: "l" | "r"): number => {
  const torso = solveTorso(pose, REST_SKELETON);
  const joints = jointPositions(solvePose(pose, REST_SKELETON), REST_SKELETON);
  const upright = conjugate(torso.chest);
  const [elbow, wrist] = [joints[`lowerarm_${side}`], joints[`hand_${side}`]].map((joint) =>
    rotate(upright, sub(joint, torso.chestOrigin)),
  );
  let nearest = Infinity;
  // From below the elbow to the knuckles.
  for (let k = 0.3; k <= 1.3; k += 0.1) {
    const [x, y, z] = elbow.map((v, i) => v + (wrist[i] - v) * k);
    if (y < TRUNK[0] || y > TRUNK[1]) continue;
    nearest = Math.min(nearest, Math.hypot(x / CHEST[0], z / CHEST[1]));
  }
  return nearest;
};
