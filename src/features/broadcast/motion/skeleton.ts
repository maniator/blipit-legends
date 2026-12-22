import type { Vec3 } from "@feat/broadcast/field/geometry";

import restData from "./skeletonRest.json";
import type { BoneName, SkeletonRest } from "./types";
import { addScaled, cross, length, sub } from "./vec";

export type Side = "l" | "r";
export const SIDES: readonly Side[] = ["l", "r"];

export const REST_SKELETON = restData as unknown as SkeletonRest;

/** Bind-pose hand frames: wrist-to-knuckle direction and the normal pointing out of the palm. */
export const REST_HANDS: Record<Side, { direction: Vec3; palm: Vec3 }> = {
  l: {
    direction: restData.hands.hand_l.direction as unknown as Vec3,
    palm: restData.hands.hand_l.palm as unknown as Vec3,
  },
  r: {
    direction: restData.hands.hand_r.direction as unknown as Vec3,
    palm: restData.hands.hand_r.palm as unknown as Vec3,
  },
};

export const boneOffset = (rest: SkeletonRest, bone: BoneName): Vec3 => {
  const { parent, position } = rest.bones[bone];
  return parent ? sub(position, rest.bones[parent].position) : position;
};
export const boneLength = (rest: SkeletonRest, from: BoneName, to: BoneName): number =>
  length(sub(rest.bones[to].position, rest.bones[from].position));

/** Heights of the ankle and ball joint above the ground with the foot flat. */
export const ANKLE_HEIGHT = REST_SKELETON.bones.foot_l.position[1];
export const BALL_HEIGHT = REST_SKELETON.bones.ball_l.position[1];
/** Ankle to ball joint along the foot. */
export const FOOT_LENGTH =
  REST_SKELETON.bones.ball_l.position[2] - REST_SKELETON.bones.foot_l.position[2];

export const ARM_REACH =
  boneLength(REST_SKELETON, "upperarm_l", "lowerarm_l") +
  boneLength(REST_SKELETON, "lowerarm_l", "hand_l");
export const LEG_REACH =
  boneLength(REST_SKELETON, "thigh_l", "calf_l") + boneLength(REST_SKELETON, "calf_l", "foot_l");

/** Where things sit in a hand, as distances along the hand direction and out of the palm. */
export interface HandPoint {
  along: number;
  out: number;
  /** Metres toward the little finger; negative toward the thumb. */
  across?: number;
}
/** The `gripL` or `gripR` at which a hand hangs loose: 0 is flat, 1 a fist. */
export const LOOSE_GRIP = 0.45;
/** Center of a gripped handle. */
export const GRIP: HandPoint = { along: 0.088, out: 0.03 };
/** Center of a ball held in the fingertips. */
export const BALL_IN_FINGERS: HandPoint = { along: 0.135, out: 0.052 };
/**
 * Center of a ball in the pocket of a glove or mitt, between thumb and first finger. Measured on
 * the shapes in `scripts/broadcast/characters` (`mitt.py`, `scans.py`): any higher and it sticks out through
 * the fingers when the glove closes.
 */
export const GLOVE_POCKET: HandPoint = { along: 0.102, out: 0.058, across: -0.022 };

/** Bat, measured from the bottom hand's grip center toward the barrel. */
export const BAT = {
  topHand: 0.084,
  sweetSpot: 0.62,
  barrelEnd: 0.79,
  knob: -0.07,
} as const;

export const handPoint = (
  side: Side,
  { wrist, dir, palm }: { wrist: Vec3; dir: Vec3; palm: Vec3 },
  at: HandPoint,
): Vec3 => {
  const point = addScaled(addScaled(wrist, dir, at.along), palm, at.out);
  return addScaled(point, cross(dir, palm), (at.across ?? 0) * (side === "l" ? 1 : -1));
};
