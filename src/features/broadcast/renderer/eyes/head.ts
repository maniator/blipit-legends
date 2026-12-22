import type { GroundPoint, Vec3 } from "@feat/broadcast/field/geometry";
import { REST_SKELETON, solvePose } from "@feat/broadcast/motion";
import { boneOffset } from "@feat/broadcast/motion/skeleton";
import type { BoneName } from "@feat/broadcast/motion/types";
import { add, multiply, rotate } from "@feat/broadcast/motion/vec";
import { sampleActor, sampleRoot, toWorld } from "@feat/broadcast/timeline/sampling";
import type { ActorTrack } from "@feat/broadcast/timeline/types";

export interface HeadPlace {
  /** World point about which the head turns. */
  at: Vec3;
  /** Which way the chest faces. */
  facing: number;
  /** Where the person stands. */
  feet: Vec3;
  /** Over the ground, in metres a second along x and z. */
  moving: GroundPoint;
}

const UP_THE_BACK: readonly BoneName[] = ["spine_01", "spine_02", "spine_03", "neck_01", "head"];
/** Below this share of a level look, a body lies down and its chest says nothing about facing. */
const LYING = 0.35;

/** Seconds across which a pace is measured, so that it changes smoothly. */
const PACE = 0.3;
const movingAt = (track: ActorTrack, time: number): GroundPoint => {
  const [from, to] = [-0.5, 0.5].map((k) => sampleRoot(track, time + k * PACE).at);
  return [(to[0] - from[0]) / PACE, (to[1] - from[1]) / PACE];
};

/** Where a person's head is, worked out from the bones alone. */
export const headOf = (track: ActorTrack, time: number): HeadPlace => {
  const { root, scale, pose } = sampleActor(track, time);
  const { pelvisPosition, rotations } = solvePose(pose, REST_SKELETON);
  let at = pelvisPosition;
  let turn = rotations.pelvis;
  let chest = turn;
  for (const bone of UP_THE_BACK) {
    at = add(at, rotate(turn, boneOffset(REST_SKELETON, bone)));
    turn = multiply(turn, rotations[bone]);
    if (bone === "spine_03") chest = turn;
  }
  const [x, , z] = rotate(chest, [0, 0, 1]);
  const upright = Math.hypot(x, z) > LYING;
  return {
    at: toWorld(root, scale, at),
    facing: root.yaw + (upright ? Math.atan2(x, z) : 0),
    feet: toWorld(root, scale, [0, 0, 0]),
    moving: movingAt(track, time),
  };
};
