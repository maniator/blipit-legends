import type { GroundPoint, Vec3 } from "../../field/geometry";
import { groundHeight } from "../../field/ground";
import { REST_SKELETON, solvePose } from "../../motion";
import { boneOffset } from "../../motion/skeleton";
import type { BoneName } from "../../motion/types";
import { add, multiply, rotate } from "../../motion/vec";
import { isLocomotion, sampleActor, toWorld } from "../../timeline/sampling";
import type { ActorTrack } from "../../timeline/types";

export interface HeadPlace {
  /** World point about which the head turns. */
  at: Vec3;
  /** Which way the chest faces. */
  facing: number;
  /** Where the person stands. */
  feet: Vec3;
  /** Over the ground, in metres a second along x and z. */
  moving: GroundPoint;
  /** On the way somewhere, and not just shifting about on the spot. */
  walks: boolean;
}

const UP_THE_BACK: readonly BoneName[] = ["spine_01", "spine_02", "spine_03", "neck_01", "head"];
/** Below this share of a level look, a body lies down and its chest says nothing about facing. */
const LYING = 0.35;

/** Seconds across which a pace is measured, so that it changes smoothly. */
const PACE = 0.3;
/** The hips on the ground: a slide or a first step carries the body metres from its root. */
const hipsAt = ({ root, scale, pose }: ReturnType<typeof sampleActor>): GroundPoint => {
  const [x, , z] = toWorld(root, scale, pose.pelvis);
  return [x, z];
};
const movingAt = (track: ActorTrack, time: number): GroundPoint => {
  const [from, to] = [-0.5, 0.5].map((k) => hipsAt(sampleActor(track, time + k * PACE)));
  return [(to[0] - from[0]) / PACE, (to[1] - from[1]) / PACE];
};

const walksAt = ({ segments }: ActorTrack, time: number): boolean => {
  const now = segments.findLast(({ t0 }) => t0 <= time) ?? segments[0];
  return now !== undefined && isLocomotion(now.motion);
};

/** Where a person's head is, worked out from the bones alone. */
export const headOf = (track: ActorTrack, time: number): HeadPlace => {
  const person = sampleActor(track, time);
  const { root, scale, pose } = person;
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
  const [hipX, hipZ] = hipsAt(person);
  return {
    at: toWorld(root, scale, at),
    facing: root.yaw + (upright ? Math.atan2(x, z) : 0),
    feet: [hipX, groundHeight(...root.at), hipZ],
    moving: movingAt(track, time),
    walks: walksAt(track, time),
  };
};
