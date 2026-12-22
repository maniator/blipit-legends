import skeletonRest from "@feat/broadcast/motion/skeletonRest.json";
import { Vector3 } from "three";

import type { PartGeometry } from "../assets";
import { LARGER, settleHead } from "../head";

const HEAD = new Vector3(...skeletonRest.bones.head.position);
const TYPICAL = new Vector3(0, 1.636, 0.118).sub(HEAD);
const known = new WeakMap<PartGeometry, Vector3>();

/**
 * Between this face's lips, from the head joint. Faces differ by a centimetre or two, and a
 * bubble that starts beside the mouth is worse than none, so it is read off the face itself: the
 * lips are what moves when it purses them.
 */
export const lipsOf = (head: PartGeometry): Vector3 => {
  let lips = known.get(head);
  if (lips) return lips;
  const moves = head.shapes.get("pucker");
  const position = settleHead(head.position);
  const sum = new Vector3();
  let total = 0;
  let front = -Infinity;
  for (let i = 0; moves && i < position.length; i += 3) {
    const far = Math.hypot(moves[i], moves[i + 1], moves[i + 2]) ** 4;
    if (far === 0) continue;
    total += far;
    sum.x += position[i] * far;
    sum.y += position[i + 1] * far;
    if (far > 1e-12) front = Math.max(front, position[i + 2] + moves[i + 2] * (1 + LARGER));
  }
  lips = Number.isFinite(front)
    ? new Vector3(sum.x / total, sum.y / total, front).sub(HEAD)
    : TYPICAL.clone();
  known.set(head, lips);
  return lips;
};
