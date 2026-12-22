import type { Vec3 } from "@feat/broadcast/field/geometry";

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
import { solveTorso } from "./solver";
import type { BodyPose } from "./types";
import {
  add,
  addScaled,
  clamp,
  fromYawPitchRoll,
  length,
  lerp,
  normalize,
  rotate,
  scale,
  sub,
} from "./vec";

const ARM_LIMIT = 0.535;

const handOf = (pose: BodyPose, side: Side) =>
  side === "l"
    ? { wrist: pose.handL, dir: pose.handDirL, palm: pose.palmL }
    : { wrist: pose.handR, dir: pose.handDirR, palm: pose.palmR };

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
  let k = 1;
  while (k > 0.01 && !fits(k)) k -= 0.1;
  return scale(shift, Math.max(0, k));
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
  const delta = scale(sub(target, ballPoint(pose, held, throws)), clamp(weight, 0, 1));
  const own = side === "l" ? pose.handL : pose.handR;
  const wrist = add(own, delta);
  // A hand that was already held out farther than the arm goes comes in with the reach, not at once.
  const out = length(sub(own, shoulderOf(solveTorso(pose, REST_SKELETON), side, own)));
  const limit = lerp(Math.max(ARM_LIMIT, out), ARM_LIMIT, clamp(weight, 0, 1));
  let next: BodyPose = side === "l" ? { ...pose, handL: wrist } : { ...pose, handR: wrist };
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
    next =
      side === "l"
        ? { ...next, handR: add(next.handR, shift) }
        : { ...next, handL: add(next.handL, shift) };
  }
  return next;
};
