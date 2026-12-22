import type { Vec3 } from "@feat/broadcast/field/geometry";

import { type ArmGoal, FOREARM, orientHand, UPPER_ARM } from "./arms";
import {
  ANKLE_HEIGHT,
  BALL_HEIGHT,
  BAT,
  boneOffset,
  FOOT_LENGTH,
  GRIP,
  LEG_REACH,
  REST_SKELETON,
  type Side,
} from "./skeleton";
import {
  bendDirection,
  clavicleOrigin,
  solveClavicle,
  solveJoint,
  solveTorso,
  type TorsoFrame,
} from "./solver";
import type { BodyPose, Fingers } from "./types";
import {
  add,
  addScaled,
  clamp,
  conjugate,
  cross,
  DEG,
  dot,
  fromYawPitchRoll,
  mix,
  normalize,
  reject,
  rotate,
  smooth,
  sub,
} from "./vec";

/** Contact point under the ball of the foot, then yaw and heel lift in radians. */
export interface FootGoal {
  ball: Vec3;
  yaw: number;
  pitch: number;
  /** Extra outward turn of the knee, degrees. */
  splay?: number;
  /** How far the foot carries no weight and just follows the shin, 0 to 1. */
  loose?: number;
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
  /** Already falling: the hands still finish their motion from it, but nobody holds it. */
  dropped?: boolean;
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
  /** Fingers of the right hand held out on their own. */
  fingersR?: Fingers;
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

/** Where the shoulder is while the arm hangs: arms are authored from there. */
export const restingShoulder = (torso: TorsoFrame, side: Side): Vec3 =>
  add(
    clavicleOrigin(torso, REST_SKELETON, side),
    rotate(torso.chest, boneOffset(REST_SKELETON, `upperarm_${side}`)),
  );

const elbowBend = (torso: TorsoFrame, side: Side, shoulder: Vec3, wrist: Vec3, pole: Vec3): Vec3 =>
  bendDirection(
    shoulder,
    wrist,
    pole,
    rotate(torso.chest, [side === "l" ? 0.4 : -0.4, -0.8, -0.4]),
  );

/** Wrist and hand placement for an arm goal on a given torso. */
export const placeArm = (torso: TorsoFrame, side: Side, goal: ArmGoal) => {
  const wrist = add(restingShoulder(torso, side), rotate(torso.chest, goal.at));
  const shoulder = shoulderOf(torso, side, wrist);
  const elbowDir = elbowBend(torso, side, shoulder, wrist, rotate(torso.chest, goal.elbow));
  const { joint } = solveJoint(shoulder, wrist, elbowDir, UPPER_ARM, FOREARM);
  return {
    wrist,
    pole: rotate(torso.chest, goal.elbow),
    elbowDir,
    ...orientHand(side, shoulder, joint, wrist, goal.turn, goal.flex),
  };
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
): { wrist: Vec3; dir: Vec3; palm: Vec3; bend: Vec3 } => {
  const s = side === "l" ? 1 : -1;
  const settle = (wrist: Vec3): { forearm: Vec3; bend: Vec3 } => {
    const shoulder = shoulderOf(torso, side, wrist);
    const bend = elbowBend(torso, side, shoulder, wrist, elbowDir);
    const { joint } = solveJoint(shoulder, wrist, bend, UPPER_ARM, FOREARM);
    return { forearm: normalize(sub(wrist, joint)), bend };
  };
  const wrap = (forearm: Vec3): { wrist: Vec3; dir: Vec3; palm: Vec3 } => {
    const along = clamp(dot(forearm, handle), -0.45, 0.6);
    // Knuckles follow the forearm, so the wrist stays straight. Only when the handle runs nearly
    // along the forearm are they drawn down and ahead of the chest, or the wrist would flip.
    const straight = reject(forearm, handle);
    const lost = 1 - smooth((Math.hypot(...straight) - 0.25) / 0.7);
    const ahead = rotate(torso.chest, [-s * 0.2, -0.6, 0.3]);
    const across = normalize(reject(addScaled(straight, ahead, 1.1 * lost), handle));
    const dir = normalize(addScaled(across, handle, along * 0.75));
    let palm = normalize(cross(dir, handle));
    if (s < 0) palm = [-palm[0], -palm[1], -palm[2]];
    return { wrist: addScaled(addScaled(grip, dir, -GRIP.along), palm, -GRIP.out), dir, palm };
  };
  // Guessed from the handle, then once more from where that puts the wrist. Repeated until it
  // settled, a forearm in line with the handle has two answers and the wrist flips between them.
  const near = addScaled(grip, normalize(sub(shoulderOf(torso, side, grip), grip)), GRIP.along);
  const held = wrap(settle(wrap(settle(near).forearm).wrist).forearm);
  return { ...held, bend: settle(held.wrist).bend };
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

/**
 * How far the hips have to come down before a leg can put its foot where it belongs, metres. They
 * may begin `early`, that many metres before the leg would be straight.
 */
export const hipDrop = (
  { pelvis, pelvisRot }: Pick<Frame, "pelvis" | "pelvisRot">,
  foot: FootGoal,
  { side, early = 0 }: { side: Side; early?: number },
): number => {
  const socket = rotate(fromYawPitchRoll(pelvisRot), boneOffset(REST_SKELETON, `thigh_${side}`));
  const [x, y, z] = sub(add(pelvis, socket), ankleOver(foot));
  const reach = LEG_REACH * 0.995;
  const over = y - Math.sqrt(Math.max(0, reach * reach - x * x - z * z));
  if (over >= early) return over;
  // Gently into it and out of it, instead of all at once as the leg goes straight.
  return over <= -early ? 0 : (over + early) ** 2 / (4 * early);
};

const kneeDirection = (torso: TorsoFrame, origin: Vec3, foot: FootGoal, side: Side): Vec3 => {
  const out = side === "l" ? 1 : -1;
  const forward = rotate(torso.pelvis, [0, 0, 1]);
  const yaw = foot.yaw + out * (foot.splay ?? 0) * DEG;
  const dip = clamp(foot.pitch, -0.6, 1.4);
  const toe: Vec3 = [
    Math.sin(yaw) * Math.cos(dip),
    -Math.sin(dip) * 0.3,
    Math.cos(yaw) * Math.cos(dip),
  ];
  const outward = rotate(torso.pelvis, [out, 0, 0]);
  const open = 0.08 + Math.max(0, foot.splay ?? 0) / 40;
  const hip = add(origin, rotate(torso.pelvis, boneOffset(REST_SKELETON, `thigh_${side}`)));
  const ankle = ankleOver(foot);
  // A heel kicked up behind leaves the knee pointing at the ground, never out to the side.
  const leg = normalize(sub(ankle, hip), [0, -1, 0]);
  const behind = smooth(clamp(-dot(leg, forward) / 0.6, 0, 1));
  const down = cross(leg, rotate(torso.pelvis, [1, 0, 0]));
  const spare = mix(outward, down, behind);
  return bendDirection(hip, ankle, addScaled(add(forward, toe), outward, open), spare);
};

/** Turn an authored frame into the solver's goals. */
export const finishFrame = (frame: Frame): BodyPose => {
  const torso = solveTorso(frame, REST_SKELETON);
  const left = placeArm(torso, "l", frame.armL);
  const right = placeArm(torso, "r", frame.armR);
  let batDir: Vec3 | null = null;
  if (frame.bat) {
    const { grip, spread, bottom, top } = frame.bat;
    const handle = normalize(frame.bat.dir);
    batDir = frame.bat.dropped ? null : handle;
    // Right-handed batters hold the knob end in the left hand.
    const holds = [
      { arm: left, side: "l" as const, at: grip, weight: bottom },
      { arm: right, side: "r" as const, at: addScaled(grip, handle, spread), weight: top },
    ];
    for (const { arm, side, at, weight } of holds) {
      if (weight <= 0) continue;
      const held = holdHandle(torso, side, at, handle, arm.pole);
      arm.wrist = mix(arm.wrist, held.wrist, weight);
      // Two opposed bends average to nothing, so the elbow is settled again for the blended wrist.
      const pole = mix(arm.elbowDir, held.bend, weight);
      arm.elbowDir = elbowBend(torso, side, shoulderOf(torso, side, arm.wrist), arm.wrist, pole);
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
    kneeL: kneeDirection(torso, frame.pelvis, frame.footL, "l"),
    kneeR: kneeDirection(torso, frame.pelvis, frame.footR, "r"),
    footL: ankleOver(frame.footL),
    footR: ankleOver(frame.footR),
    footRotL: [frame.footL.yaw, frame.footL.pitch],
    footRotR: [frame.footR.yaw, frame.footR.pitch],
    ...((frame.footL.loose || frame.footR.loose) && {
      footLoose: [frame.footL.loose ?? 0, frame.footR.loose ?? 0] as const,
    }),
    gripL: frame.gripL,
    gripR: frame.gripR,
    ...(frame.fingersR && { fingers: [[0, 0, 0, 0], frame.fingersR] as const }),
    batDir,
  };
};

export const HANDLE_SPREAD = BAT.topHand;
