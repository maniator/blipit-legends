import type { Vec3 } from "@feat/broadcast/field/geometry";

import { shoulderOf } from "./frame";
import { GRIP, REST_SKELETON, type Side } from "./skeleton";
import { solveTorso } from "./solver";
import type { BodyPose } from "./types";
import {
  add,
  addScaled,
  clamp,
  cross,
  DEG,
  dot,
  mix,
  normalize,
  reject,
  rotate,
  scale,
} from "./vec";

/** How far the thumb's side of a handle can lie toward the wrist or the fingertips in a fist. */
const LEAN = [-20 * DEG, 30 * DEG] as const;

const keysOf = (side: Side) =>
  side === "l"
    ? (["handL", "handDirL", "palmL"] as const)
    : (["handR", "handDirR", "palmR"] as const);

/**
 * The way a bat lies in a closed hand that is busy with something else, such as running: out on the
 * thumb's side, and from there as near to `toward` as a fist lets it be.
 */
export const batInFist = (pose: BodyPose, side: Side, toward: Vec3): Vec3 => {
  const [, dirKey, palmKey] = keysOf(side);
  const dir = normalize(pose[dirKey]);
  const palm = normalize(reject(pose[palmKey], dir));
  const thumb = scale(cross(dir, palm), side === "l" ? -1 : 1);
  const lean = clamp(Math.asin(clamp(dot(normalize(toward), dir), -1, 1)), ...LEAN);
  return addScaled(scale(thumb, Math.cos(lean)), dir, Math.sin(lean));
};

/** Where someone who runs keeps the hand with the bat, from the shoulder: up in front of the hip. */
const TUCKED: Vec3 = [0.07, -0.36, 0.27];
/** How much the arm is held there; the rest still pumps along with the legs. */
const STEADY = 0.85;

/** Runs with a bat in one hand: that arm hardly swings, or the bat would beat against the legs. */
export const tuckBatArm = (pose: BodyPose, side: Side): BodyPose => {
  const [wristKey, dirKey, palmKey] = keysOf(side);
  const elbowKey = side === "l" ? "elbowL" : "elbowR";
  const s = side === "l" ? 1 : -1;
  const torso = solveTorso(pose, REST_SKELETON);
  const seen = ([x, y, z]: Vec3): Vec3 => rotate(torso.chest, [x * s, y, z]);
  const shoulder = shoulderOf(torso, side, pose[wristKey]);
  const toward = (from: Vec3, to: Vec3): Vec3 => normalize(mix(normalize(from), seen(to), STEADY));
  return {
    ...pose,
    [wristKey]: mix(pose[wristKey], add(shoulder, seen(TUCKED)), STEADY),
    [elbowKey]: toward(pose[elbowKey], [0.45, -0.3, -0.84]),
    [dirKey]: toward(pose[dirKey], [-0.1, -0.1, 0.99]),
    [palmKey]: toward(pose[palmKey], [-1, 0, 0]),
  };
};

/**
 * Turns the hand that carries a bat until the handle runs across its palm, as it has to in a closed
 * fist. A carry only says where the arm and the bat are, and a bat can cross a flat hand at any angle.
 * The bat stays where it was: the wrist moves around it.
 */
export const closeOnBat = (pose: BodyPose, side: Side): BodyPose => {
  if (!pose.batDir) return pose;
  const [wristKey, dirKey, palmKey] = keysOf(side);
  const handle = normalize(pose.batDir);
  const [dir, palm] = [normalize(pose[dirKey]), normalize(pose[palmKey])];
  const lean = Math.asin(clamp(dot(dir, handle), -1, 1));
  const held = clamp(lean, ...LEAN);
  if (held === lean && Math.abs(dot(palm, handle)) < 1e-6) return pose;
  const square = normalize(reject(dir, handle), palm);
  // The back of the hand keeps facing where it did, as nearly as a hand around this handle can.
  const across = normalize(cross(square, handle));
  const out: Vec3 = dot(across, palm) < 0 ? scale(across, -1) : across;
  const turned = addScaled(scale(square, Math.cos(held)), handle, Math.sin(held));
  const grip = addScaled(addScaled(pose[wristKey], dir, GRIP.along), palm, GRIP.out);
  return {
    ...pose,
    [wristKey]: addScaled(addScaled(grip, turned, -GRIP.along), out, -GRIP.out),
    [dirKey]: turned,
    [palmKey]: out,
  };
};
