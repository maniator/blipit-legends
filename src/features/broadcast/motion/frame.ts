import type { Vec3 } from "@feat/broadcast/field/geometry";

import { type ArmGoal, FOREARM, orientHand, UPPER_ARM } from "./arms";
import {
  ANKLE_HEIGHT,
  BALL_HEIGHT,
  BAT,
  boneOffset,
  FOOT_LENGTH,
  GRIP,
  REST_SKELETON,
  type Side,
} from "./skeleton";
import { clavicleOrigin, solveClavicle, solveJoint, solveTorso, type TorsoFrame } from "./solver";
import type { BodyPose } from "./types";
import {
  add,
  addScaled,
  clamp,
  conjugate,
  cross,
  DEG,
  dot,
  mix,
  normalize,
  reject,
  rotate,
  sub,
} from "./vec";

/** Contact point under the ball of the foot, then yaw and heel lift in radians. */
export interface FootGoal {
  ball: Vec3;
  yaw: number;
  pitch: number;
  /** Extra outward turn of the knee, degrees. */
  splay?: number;
}

export interface BatGoal {
  /** Bottom hand's grip center, actor frame. */
  grip: Vec3;
  dir: Vec3;
  /** Distance between the hands along the handle. */
  spread: number;
  /** How far each hand follows the bat rather than its own arm goal. */
  bottom: number;
  top: number;
}

/** A pose as motions author it: torso, gaze, arms on the chest, feet on the ground. */
export interface Frame {
  pelvis: Vec3;
  pelvisRot: Vec3;
  chestRot: Vec3;
  look: Vec3;
  armL: ArmGoal;
  armR: ArmGoal;
  footL: FootGoal;
  footR: FootGoal;
  gripL: number;
  gripR: number;
  bat: BatGoal | null;
}

export const shoulderOf = (torso: TorsoFrame, side: Side, wrist: Vec3): Vec3 =>
  add(
    clavicleOrigin(torso, REST_SKELETON, side),
    rotate(
      solveClavicle(torso, REST_SKELETON, side, wrist),
      boneOffset(REST_SKELETON, `upperarm_${side}`),
    ),
  );

const restingShoulder = (torso: TorsoFrame, side: Side): Vec3 =>
  add(
    clavicleOrigin(torso, REST_SKELETON, side),
    rotate(torso.chest, boneOffset(REST_SKELETON, `upperarm_${side}`)),
  );

/** Wrist and hand placement for an arm goal on a given torso. */
export const placeArm = (torso: TorsoFrame, side: Side, goal: ArmGoal) => {
  const wrist = add(restingShoulder(torso, side), rotate(torso.chest, goal.at));
  const elbowDir = rotate(torso.chest, goal.elbow);
  const shoulder = shoulderOf(torso, side, wrist);
  const { joint } = solveJoint(shoulder, wrist, elbowDir, UPPER_ARM, FOREARM);
  return { wrist, elbowDir, ...orientHand(side, shoulder, joint, wrist, goal.turn, goal.flex) };
};

/** The arm goal that puts the wrist at a point of the actor's frame. */
export const reachGoal = (torso: TorsoFrame, side: Side, wrist: Vec3, base: ArmGoal): ArmGoal => ({
  ...base,
  at: rotate(conjugate(torso.chest), sub(wrist, restingShoulder(torso, side))),
});

/** Wrap a hand around a handle through `grip` along the unit vector `handle`. */
const holdHandle = (
  torso: TorsoFrame,
  side: Side,
  grip: Vec3,
  handle: Vec3,
  elbowDir: Vec3,
): { wrist: Vec3; dir: Vec3; palm: Vec3 } => {
  const s = side === "l" ? 1 : -1;
  let wrist = grip;
  let dir: Vec3 = [0, 0, 1];
  let palm: Vec3 = [0, 1, 0];
  for (let i = 0; i < 4; i += 1) {
    const shoulder = shoulderOf(torso, side, wrist);
    const { joint } = solveJoint(shoulder, wrist, elbowDir, UPPER_ARM, FOREARM);
    const forearm = normalize(sub(wrist, joint));
    const along = clamp(dot(forearm, handle), -0.45, 0.6);
    dir = normalize(addScaled(normalize(reject(forearm, handle)), handle, along * 0.75));
    palm = normalize(cross(dir, handle));
    if (s < 0) palm = [-palm[0], -palm[1], -palm[2]];
    wrist = addScaled(addScaled(grip, dir, -GRIP.along), palm, -GRIP.out);
  }
  return { wrist, dir, palm };
};

const headRotation = (torso: TorsoFrame, look: Vec3): Vec3 => {
  const eyes = add(torso.chestOrigin, rotate(torso.chest, [0, 0.55, 0.1]));
  const toLocal = conjugate(torso.chest);
  const gaze = rotate(toLocal, normalize(sub(look, eyes), [0, 0, 1]));
  // Behind the head there is no sensible yaw; the clamp turns it to the nearer shoulder.
  const yaw = clamp(Math.atan2(gaze[0], gaze[2]), -78 * DEG, 78 * DEG);
  const pitch = clamp(-Math.asin(clamp(gaze[1], -1, 1)), -52 * DEG, 50 * DEG);
  // Athletes keep their eyes level while the trunk tilts beneath them.
  const up = rotate(toLocal, [0, 1, 0]);
  const x = Math.cos(yaw) * up[0] - Math.sin(yaw) * up[2];
  const z = Math.sin(yaw) * up[0] + Math.cos(yaw) * up[2];
  const y = Math.cos(pitch) * up[1] + Math.sin(pitch) * z;
  const level = Math.atan2(-x, Math.max(0.35, y));
  return [yaw, pitch, clamp(level * 0.8, -32 * DEG, 32 * DEG)];
};

/** Ankle position when the ball of the foot touches `ball`. */
export const ankleOver = ({ ball, yaw, pitch }: FootGoal): Vec3 => {
  const rise = ANKLE_HEIGHT - BALL_HEIGHT;
  const back = FOOT_LENGTH * Math.cos(pitch) - rise * Math.sin(pitch);
  const up = FOOT_LENGTH * Math.sin(pitch) + rise * Math.cos(pitch);
  return [
    ball[0] - Math.sin(yaw) * back,
    ball[1] + BALL_HEIGHT + up,
    ball[2] - Math.cos(yaw) * back,
  ];
};

const kneeDirection = (torso: TorsoFrame, foot: FootGoal, side: Side): Vec3 => {
  const out = side === "l" ? 1 : -1;
  const forward = rotate(torso.pelvis, [0, 0, 1]);
  const yaw = foot.yaw + out * (foot.splay ?? 0) * DEG;
  const down = clamp(foot.pitch, -0.6, 1.4);
  const toe: Vec3 = [
    Math.sin(yaw) * Math.cos(down),
    -Math.sin(down) * 0.3,
    Math.cos(yaw) * Math.cos(down),
  ];
  const outward = rotate(torso.pelvis, [out, 0, 0]);
  return normalize(addScaled(add(forward, toe), outward, 0.08));
};

/** Turn an authored frame into the solver's goals. */
export const finishFrame = (frame: Frame): BodyPose => {
  const torso = solveTorso(frame, REST_SKELETON);
  const left = placeArm(torso, "l", frame.armL);
  const right = placeArm(torso, "r", frame.armR);
  let batDir: Vec3 | null = null;
  if (frame.bat) {
    const { grip, spread, bottom, top } = frame.bat;
    batDir = normalize(frame.bat.dir);
    // Right-handed batters hold the knob end in the left hand.
    const holds = [
      { arm: left, side: "l" as const, at: grip, weight: bottom },
      { arm: right, side: "r" as const, at: addScaled(grip, batDir, spread), weight: top },
    ];
    for (const { arm, side, at, weight } of holds) {
      if (weight <= 0) continue;
      const held = holdHandle(torso, side, at, batDir, arm.elbowDir);
      arm.wrist = mix(arm.wrist, held.wrist, weight);
      arm.dir = normalize(mix(arm.dir, held.dir, weight));
      arm.palm = normalize(reject(mix(arm.palm, held.palm, weight), arm.dir));
    }
  }
  return {
    pelvis: frame.pelvis,
    pelvisRot: frame.pelvisRot,
    chestRot: frame.chestRot,
    headRot: headRotation(torso, frame.look),
    handL: left.wrist,
    handR: right.wrist,
    handDirL: left.dir,
    handDirR: right.dir,
    palmL: left.palm,
    palmR: right.palm,
    elbowL: left.elbowDir,
    elbowR: right.elbowDir,
    kneeL: kneeDirection(torso, frame.footL, "l"),
    kneeR: kneeDirection(torso, frame.footR, "r"),
    footL: ankleOver(frame.footL),
    footR: ankleOver(frame.footR),
    footRotL: [frame.footL.yaw, frame.footL.pitch],
    footRotR: [frame.footR.yaw, frame.footR.pitch],
    gripL: frame.gripL,
    gripR: frame.gripR,
    batDir,
  };
};

export const HANDLE_SPREAD = BAT.topHand;
