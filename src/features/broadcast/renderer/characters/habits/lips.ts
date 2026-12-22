import skeletonRest from "@feat/broadcast/motion/skeletonRest.json";
import { Vector3 } from "three";

import type { PartGeometry } from "../assets";

const HEAD = new Vector3(...skeletonRest.bones.head.position);
const TYPICAL = new Vector3(0, 1.636, 0.118).sub(HEAD);
const known = new WeakMap<PartGeometry, Vector3>();

/** Metres around the middle of the mouth in which its front is looked for. */
const NEAR = { across: 0.012, upDown: 0.008 };

/**
 * Between this face's lips, from the head joint. Faces differ by a centimetre, and a bubble that
 * starts beside the mouth is worse than none, so it is read off the face itself: the lips are
 * what moves when it presses them together.
 */
export const lipsOf = (head: PartGeometry): Vector3 => {
  let lips = known.get(head);
  if (lips) return lips;
  const moves = head.shapes.get("press");
  const { position } = head;
  let sum = 0;
  let total = 0;
  for (let i = 0; moves && i < position.length; i += 3) {
    const far = Math.hypot(moves[i], moves[i + 1], moves[i + 2]) ** 4;
    total += far;
    sum += position[i + 1] * far;
  }
  const height = sum / total;
  let front = -Infinity;
  for (let i = 0; i < position.length; i += 3)
    if (Math.abs(position[i]) < NEAR.across && Math.abs(position[i + 1] - height) < NEAR.upDown)
      front = Math.max(front, position[i + 2]);
  lips = Number.isFinite(front) ? new Vector3(0, height, front).sub(HEAD) : TYPICAL.clone();
  known.set(head, lips);
  return lips;
};
