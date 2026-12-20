import { type Bone, Quaternion, type Vector3 } from "three";

import { bendJoint } from "./grip";

// Swing from the authored bend. Resetting to the bind pose here would
// shed the thigh's outward rotation as soon as the ankle starts moving.
function aim(bone: Bone, child: Bone, target: Vector3) {
  const from = child.position.clone().normalize().applyQuaternion(bone.quaternion);
  bone.quaternion.premultiply(new Quaternion().setFromUnitVectors(from, target.normalize()));
}

/** Aim the leg at a world-space ankle and knee pole, keeping the
 * cleat's requested orientation in the model's unscaled frame. */
export function plantLeg(
  hips: Bone,
  thigh: Bone,
  shin: Bone,
  foot: Bone,
  point: Vector3,
  pole: Vector3,
  pose: Quaternion,
) {
  const ankle = hips.worldToLocal(point.clone()).sub(thigh.position);
  const knee = bendJoint(
    shin.position.length(),
    foot.position.length(),
    ankle,
    hips.worldToLocal(pole.clone()).sub(thigh.position),
  );
  const lower = ankle.sub(knee);
  aim(thigh, shin, knee);
  aim(shin, foot, lower.applyQuaternion(thigh.quaternion.clone().invert()));
  foot.quaternion
    .copy(hips.quaternion)
    .multiply(thigh.quaternion)
    .multiply(shin.quaternion)
    .invert()
    .multiply(pose);
}
