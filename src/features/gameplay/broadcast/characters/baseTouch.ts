import { type Bone, MathUtils, type Object3D, Quaternion, Vector3 } from "three";

import { BAG_TOP, BASES, INFIELD_HEIGHT } from "../model/field";
import type { HandTargets } from "../model/types";
import { solveLimb } from "./grip";

const { smoothstep } = MathUtils;
const up = new Vector3(0, 1, 0);

function setCleat(
  thigh: Bone,
  shin: Bone,
  foot: Bone,
  ankle: Vector3,
  pole: Vector3,
  facing: Quaternion,
  weight: number,
) {
  const rotation = thigh.quaternion
    .clone()
    .multiply(shin.quaternion)
    .multiply(foot.quaternion)
    .slerp(facing, weight);
  solveLimb(thigh, shin, foot, ankle, pole);
  foot.quaternion.copy(thigh.quaternion).multiply(shin.quaternion).invert().multiply(rotation);
}

/** Plant the inside foot on the pad while the hips pass over it. The
 * stride and heading remain relative to the route, the cleat stays fixed
 * in world space during support. */
export function touchBag(
  group: Object3D,
  model: Object3D,
  bones: ReadonlyMap<string, Bone>,
  hands: HandTargets,
) {
  const { corner, throughFirst } = hands;
  const metres = corner?.metres ?? throughFirst!;
  const w = smoothstep(metres, -0.96, -0.36) * (1 - smoothstep(metres, 0.28, 0.92));
  if (!w) return;
  const thigh = bones.get("leftThigh")!,
    shin = bones.get("leftShin")!,
    foot = bones.get("leftFoot")!;
  // The incoming stride already includes the clay under the bag.
  model.position.y += w * (0.047 - INFIELD_HEIGHT);
  const [x, , z] = BASES[corner?.base ?? 1];
  const mark = new Vector3(x, BAG_TOP + 0.089 * model.scale.y, z);
  const target = new Quaternion();
  if (corner) {
    // The inside edge is left of the path tangent, independent of the box.
    mark.add(new Vector3(0.088, 0, -0.068).applyAxisAngle(up, corner.heading));
    target.setFromAxisAngle(up, corner.heading - group.rotation.y);
  } else {
    mark.x -= 0.065;
    mark.z -= 0.163;
  }
  const ankle = foot.getWorldPosition(new Vector3()).lerp(mark, w);
  // Lift the toe over the rim on approach and release. At full
  // support the studs still bear the runner's weight on the pad.
  if (corner) ankle.y += 0.026 * Math.sin(Math.PI * w);
  const pole = group.localToWorld(new Vector3(0.32, 0.56, 1));
  setCleat(thigh, shin, foot, ankle, pole, target, w);
}
