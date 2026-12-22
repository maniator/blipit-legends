import type { Vec3 } from "@feat/broadcast/field/geometry";

import { shoulderOf } from "./frame";
import { applyReach } from "./reach";
import { getMotionInfo, sampleMotion } from "./sample";
import { REST_SKELETON, type Side } from "./skeleton";
import { solveTorso } from "./solver";
import type { BodyPose, MotionMarker, MotionName } from "./types";
import {
  add,
  axisAngle,
  clamp,
  conjugate,
  cross,
  dot,
  IDENTITY,
  length,
  mix,
  multiply,
  normalize,
  rotate,
  scale,
  sub,
} from "./vec";

const KEYS = {
  l: { wrist: "handL", elbow: "elbowL", dir: "handDirL", palm: "palmL", grip: "gripL" },
  r: { wrist: "handR", elbow: "elbowR", dir: "handDirR", palm: "palmR", grip: "gripR" },
} as const;

/** Round an arc from one direction to another instead of straight through the body. */
const swing = (from: Vec3, to: Vec3, k: number): Vec3 => {
  const metres = length(from) + (length(to) - length(from)) * k;
  return scale(normalize(mix(normalize(from), normalize(to), k)), metres);
};

/** The shortest turn from one direction to another. */
const arc = (from: Vec3, to: Vec3): ReturnType<typeof axisAngle> => {
  const [a, b] = [normalize(from), normalize(to)];
  const axis = cross(a, b);
  if (length(axis) < 1e-5) return IDENTITY;
  return axisAngle(normalize(axis), Math.acos(clamp(dot(a, b), -1, 1)));
};

/** Reaches for a point with the whole arm: elbow and hand turn with it, so no wrist is bent. */
export const reachWithArm = (
  pose: BodyPose,
  held: "glove" | "throwing",
  target: Vec3,
  { side, weight, throws }: { side: Side; weight: number; throws: "L" | "R" },
): BodyPose => {
  const { wrist, elbow, dir, palm } = KEYS[side];
  let next = pose;
  for (let i = 0; i < 3; i += 1) {
    const before = shoulderOf(solveTorso(next, REST_SKELETON), side, next[wrist]);
    const moved = applyReach(next, held, target, weight, throws);
    const after = shoulderOf(solveTorso(moved, REST_SKELETON), side, moved[wrist]);
    if (i === 2) return moved;
    const turn = arc(sub(next[wrist], before), sub(moved[wrist], after));
    next = {
      ...next,
      [wrist]: add(before, rotate(turn, sub(next[wrist], before))),
      [elbow]: rotate(turn, next[elbow]),
      [dir]: rotate(turn, next[dir]),
      [palm]: rotate(turn, next[palm]),
    };
  }
  return next;
};

/**
 * One arm of somebody who is busy with something else, on its way walking say, doing what the
 * same arm does in another motion: raised as in that motion, with its elbow and its hand turned
 * the way they were recorded. `after` counts seconds from the marker of that motion.
 */
export const borrowArm = (
  pose: BodyPose,
  { motion, marker, after }: { motion: MotionName; marker: MotionMarker; after: number },
  side: Side,
  weight: number,
): BodyPose => {
  if (weight <= 0) return pose;
  const params = { side: side === "r" ? "R" : "L", style: 0.5 } as const;
  const { markers, duration } = getMotionInfo(motion, params);
  const t = Math.min(duration, Math.max(0, (markers[marker] ?? 0) + after));
  const model = sampleMotion(motion, t, params);
  const [mine, theirs] = [solveTorso(pose, REST_SKELETON), solveTorso(model, REST_SKELETON)];
  const turn = multiply(mine.chest, conjugate(theirs.chest));
  const { wrist, elbow, dir, palm, grip } = KEYS[side];
  const shoulder = shoulderOf(mine, side, pose[wrist]);
  const wanted = rotate(turn, sub(model[wrist], shoulderOf(theirs, side, model[wrist])));
  const toward = (key: typeof elbow | typeof dir | typeof palm): Vec3 =>
    normalize(mix(pose[key], rotate(turn, model[key]), weight));
  return {
    ...pose,
    [wrist]: add(shoulder, swing(sub(pose[wrist], shoulder), wanted, weight)),
    [elbow]: toward(elbow),
    [dir]: toward(dir),
    [palm]: toward(palm),
    [grip]: pose[grip] + (model[grip] - pose[grip]) * weight,
  };
};
