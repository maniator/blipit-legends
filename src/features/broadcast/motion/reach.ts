import type { Vec3 } from "@feat/broadcast/field/geometry";

import { FOREARM, UPPER_ARM } from "./arms";
import { shoulderOf } from "./frame";
import {
  BALL_HEIGHT,
  BALL_IN_FINGERS,
  boneOffset,
  FOOT_LENGTH,
  GLOVE_POCKET,
  handPoint,
  LEG_REACH,
  REST_SKELETON,
  type Side,
} from "./skeleton";
import { solveJoint, solveTorso } from "./solver";
import type { BodyPose } from "./types";
import {
  add,
  addScaled,
  axisAngle,
  clamp,
  cross,
  DEG,
  dot,
  fromYawPitchRoll,
  length,
  lerp,
  normalize,
  perpendicular,
  reject,
  rotate,
  scale,
  sub,
} from "./vec";

const ARM_LIMIT = 0.535;
/** How far a wrist bends any way, and how far a forearm turns either way from thumb-up. */
const WRIST_BENDS = 65 * DEG;
const FOREARM_TURNS = 95 * DEG;

const handOf = (pose: BodyPose, side: Side) =>
  side === "l"
    ? { wrist: pose.handL, dir: pose.handDirL, palm: pose.palmL }
    : { wrist: pose.handR, dir: pose.handDirR, palm: pose.palmR };

const withHand = (
  pose: BodyPose,
  side: Side,
  { wrist, dir, palm }: { wrist: Vec3; dir: Vec3; palm: Vec3 },
): BodyPose =>
  side === "l"
    ? { ...pose, handL: wrist, handDirL: dir, palmL: palm }
    : { ...pose, handR: wrist, handDirR: dir, palmR: palm };

/** Center of a ball held by the glove or the bare hand. `throws` is the player's throwing side. */
export const ballPoint = (
  pose: BodyPose,
  held: "glove" | "throwing",
  throws: "L" | "R" = "R",
): Vec3 => {
  const side: Side = (held === "glove") === (throws === "R") ? "l" : "r";
  return handPoint(side, handOf(pose, side), held === "glove" ? GLOVE_POCKET : BALL_IN_FINGERS);
};

/** Fingertips-side center of a hand, for touching a base. */
export const palmPoint = (pose: BodyPose, side: Side): Vec3 =>
  handPoint(side, handOf(pose, side), { along: 0.13, out: 0.02 });

/** Under the ball of a foot. */
export const solePoint = (pose: BodyPose, side: Side): Vec3 => {
  const ankle = side === "l" ? pose.footL : pose.footR;
  const [yaw, pitch] = side === "l" ? pose.footRotL : pose.footRotR;
  const offset = boneOffset(REST_SKELETON, `ball_${side}`);
  const ball = add(ankle, rotate(fromYawPitchRoll([yaw, pitch, 0]), [0, offset[1], FOOT_LENGTH]));
  return [ball[0], ball[1] - BALL_HEIGHT, ball[2]];
};

/** Farthest the pelvis can move by `shift` with both planted legs still able to reach. */
const legsAllow = (pose: BodyPose, shift: Vec3): Vec3 => {
  const rotation = fromYawPitchRoll(pose.pelvisRot);
  const fits = (k: number): boolean =>
    (["l", "r"] as const).every((side) => {
      const hip = add(
        addScaled(pose.pelvis, shift, k),
        rotate(rotation, boneOffset(REST_SKELETON, `thigh_${side}`)),
      );
      const ankle = side === "l" ? pose.footL : pose.footR;
      const before = add(pose.pelvis, rotate(rotation, boneOffset(REST_SKELETON, `thigh_${side}`)));
      return length(sub(ankle, hip)) <= Math.max(LEG_REACH * 0.99, length(sub(ankle, before)));
    });
  if (fits(1)) return shift;
  // Halved down to it: a coarser search would have the hips jump from one step to the next.
  let [k, step] = [0, 0.5];
  for (let i = 0; i < 9; i += 1, step /= 2) if (fits(k + step)) k += step;
  return scale(shift, k);
};

interface WristAngles {
  forearm: Vec3;
  /** Between the forearm and the hand. */
  bend: number;
  /** Of the forearm, from thumb-up. */
  turn: number;
}

const wristOf = (pose: BodyPose, side: Side): WristAngles => {
  const { wrist, dir, palm } = handOf(pose, side);
  const shoulder = shoulderOf(solveTorso(pose, REST_SKELETON), side, wrist);
  const pole = side === "l" ? pose.elbowL : pose.elbowR;
  const { joint, bend: elbow } = solveJoint(shoulder, wrist, pole, UPPER_ARM, FOREARM);
  const forearm = normalize(sub(wrist, joint));
  const neutral = normalize(reject(scale(elbow, -1), forearm), perpendicular(forearm));
  const straight = rotate(
    axisAngle(
      normalize(cross(dir, forearm), perpendicular(forearm)),
      Math.acos(clamp(dot(dir, forearm), -1, 1)),
    ),
    palm,
  );
  const thumb = scale(cross(straight, forearm), side === "l" ? 1 : -1);
  return {
    forearm,
    bend: Math.acos(clamp(dot(dir, forearm), -1, 1)),
    turn: Math.atan2(dot(cross(neutral, thumb), forearm), dot(neutral, thumb)),
  };
};

/**
 * The hand keeps facing the way it did as the arm goes somewhere else, but no farther than a wrist
 * and a forearm go; past that it turns along with the arm.
 */
const easeWrist = (
  pose: BodyPose,
  side: Side,
  authored: WristAngles,
): { dir: Vec3; palm: Vec3 } => {
  const wanted = handOf(pose, side);
  const { forearm, bend, turn } = wristOf(pose, side);
  // Counted on from the turn it had, so that going past half a circle does not flip it over.
  const swung = turn - authored.turn;
  const on = authored.turn + Math.atan2(Math.sin(swung), Math.cos(swung));
  const most = Math.max(FOREARM_TURNS, Math.abs(authored.turn));
  const twist = axisAngle(forearm, clamp(on, -most, most) - on);
  const [dir, palm] = [rotate(twist, wanted.dir), rotate(twist, wanted.palm)];
  const over = bend - Math.max(WRIST_BENDS, authored.bend);
  if (over <= 0) return { dir, palm };
  const back = axisAngle(normalize(cross(dir, forearm), perpendicular(forearm)), over);
  return { dir: rotate(back, dir), palm: rotate(back, palm) };
};

/**
 * Leans, steps the hips over and sinks until the arm on this side is long enough for where its
 * hand is wanted. `both` hands stay put when they hold one bat. `limit` is how far the arm may go.
 */
export const leanInto = (
  pose: BodyPose,
  side: Side,
  { both = false, limit = ARM_LIMIT }: { both?: boolean; limit?: number } = {},
): BodyPose => {
  const wrist = side === "l" ? pose.handL : pose.handR;
  let next = pose;
  for (let i = 0; i < 4; i += 1) {
    const shoulder = shoulderOf(solveTorso(next, REST_SKELETON), side, wrist);
    const line = sub(wrist, shoulder);
    const short = length(line) - limit;
    if (short <= 0.001) break;
    const pull = scale(normalize(line), short);
    const shift = legsAllow(next, [pull[0], clamp(pull[1], -0.25, 0.12), pull[2]]);
    const [yaw, pitch, roll] = next.chestRot;
    const bend = clamp(-pull[1] * 0.9 + Math.hypot(pull[0], pull[2]) * 0.4, -0.12, 0.2);
    next = {
      ...next,
      pelvis: add(next.pelvis, shift),
      chestRot: [yaw, clamp(pitch + bend, -0.5, 0.9), roll],
    };
    // Everything that rides on the trunk moves with it; the reaching hand stays on the ball.
    if (both) continue;
    next =
      side === "l"
        ? { ...next, handR: add(next.handR, shift) }
        : { ...next, handL: add(next.handL, shift) };
  }
  return next;
};

/**
 * Bring a held-ball point to `target`. The arm does what it can; what it cannot reach, the
 * trunk and legs make up by leaning, stepping the hips over and sinking.
 */
export const applyReach = (
  pose: BodyPose,
  held: "glove" | "throwing",
  target: Vec3,
  weight: number,
  throws: "L" | "R" = "R",
): BodyPose => {
  if (weight <= 0) return pose;
  const side: Side = (held === "glove") === (throws === "R") ? "l" : "r";
  const hold = held === "glove" ? GLOVE_POCKET : BALL_IN_FINGERS;
  const before = handOf(pose, side);
  const point = ballPoint(pose, held, throws);
  const goal = addScaled(point, sub(target, point), clamp(weight, 0, 1));
  const authored = wristOf(pose, side);
  const wristFor = (hand: { dir: Vec3; palm: Vec3 }): Vec3 =>
    add(goal, sub(before.wrist, handPoint(side, { ...before, ...hand }, hold)));
  // Begun from where the ball is: a wrist close to the body has the forearm swing round with it.
  const shoulderNow = shoulderOf(solveTorso(pose, REST_SKELETON), side, goal);
  let wrist = addScaled(goal, normalize(sub(shoulderNow, goal)), hold.along);
  let eased: { dir: Vec3; palm: Vec3 } = before;
  // Half way each time: in full steps the wrist can swing between two answers, a hand's width apart.
  for (let i = 0; i < 8; i += 1) {
    const next = easeWrist(withHand(pose, side, { ...eased, wrist }), side, authored);
    const dir = normalize(add(eased.dir, next.dir), next.dir);
    eased = { dir, palm: normalize(reject(add(eased.palm, next.palm), dir), next.palm) };
    wrist = wristFor(eased);
  }
  // A hand that was already held out farther than the arm goes comes in with the reach, not at once.
  const out = length(
    sub(before.wrist, shoulderOf(solveTorso(pose, REST_SKELETON), side, before.wrist)),
  );
  const limit = lerp(Math.max(ARM_LIMIT, out), ARM_LIMIT, clamp(weight, 0, 1));
  return leanInto(withHand(pose, side, { ...eased, wrist }), side, { limit });
};
