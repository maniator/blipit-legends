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

/** An arm that has a bat to look after, seen from its own shoulder: x away from the body, y up, z ahead. */
interface BatArm {
  wrist: Vec3;
  elbow: Vec3;
  dir: Vec3;
  /** How much the arm is held there; the rest still moves with the body. */
  steady: number;
}

const BAT_ARMS = {
  /** Running: up in front of the hip, hardly swinging, or the bat would beat against the legs. */
  tucked: {
    wrist: [0.07, -0.36, 0.27],
    elbow: [0.45, -0.3, -0.84],
    dir: [-0.1, -0.1, 0.99],
    steady: 0.85,
  },
  /** Standing about: down beside the leg. */
  hanging: {
    wrist: [0.17, -0.49, 0.08],
    elbow: [0.4, 0, -0.9],
    dir: [0.02, -0.98, 0.2],
    steady: 1,
  },
} as const satisfies Record<string, BatArm>;

/** Gives the arm with the bat something of its own to do in a motion that knows of no bat. */
export const placeBatArm = (pose: BodyPose, side: Side, how: keyof typeof BAT_ARMS): BodyPose => {
  const { wrist, elbow, dir, steady } = BAT_ARMS[how];
  const [wristKey, dirKey, palmKey] = keysOf(side);
  const elbowKey = side === "l" ? "elbowL" : "elbowR";
  const s = side === "l" ? 1 : -1;
  const torso = solveTorso(pose, REST_SKELETON);
  const frame = how === "tucked" ? torso.chest : torso.pelvis;
  const seen = ([x, y, z]: Vec3): Vec3 => rotate(frame, [x * s, y, z]);
  const shoulder = shoulderOf(torso, side, pose[wristKey]);
  const toward = (from: Vec3, to: Vec3): Vec3 => normalize(mix(normalize(from), seen(to), steady));
  return {
    ...pose,
    [wristKey]: mix(pose[wristKey], add(shoulder, seen(wrist)), steady),
    [elbowKey]: toward(pose[elbowKey], elbow),
    [dirKey]: toward(pose[dirKey], dir),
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
