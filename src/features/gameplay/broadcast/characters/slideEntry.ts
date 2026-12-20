import { type Bone, type Object3D, Quaternion, Vector3 } from "three";

import { easeBetween } from "../model/pitchMotion";
import type { HandTargets } from "../model/types";
import { plantStride, soleHeight } from "./gait";

export type Reach = Omit<NonNullable<HandTargets["slide"]>, "style"> & {
  progress: number;
  mirror: boolean;
};

/** Solving to a planted hand or foot can twist the limb even if the
 * joints line up. Blend all three rotations from the underlying pose. */
export function joinPlant(root: Bone, joint: Bone, end: Bone, weight: number) {
  if (weight >= 1) return;
  const upper = root.quaternion.clone(),
    lower = joint.quaternion.clone(),
    tip = end.quaternion.clone();
  return () => {
    root.quaternion.slerp(upper, 1 - weight);
    joint.quaternion.slerp(lower, 1 - weight);
    end.quaternion.slerp(tip, 1 - weight);
  };
}

/** Unwind the shin around its long axis as the sole levels out.
 * Keep the solved knee and ankle centers fixed through the turn. */
export function unwindShin(hips: Bone, thigh: Bone, shin: Bone, foot: Bone, weight: number) {
  const upper = hips.quaternion.clone().multiply(thigh.quaternion);
  const axis = foot.position.clone().normalize();
  const base = upper.clone().multiply(shin.quaternion);
  const roll = new Quaternion().setFromUnitVectors(axis, axis.clone().applyQuaternion(base));
  shin.quaternion.slerp(upper.clone().invert().multiply(roll), weight);
  return upper.multiply(shin.quaternion).invert();
}

/** Preserve the last sprinting stride on both entries, including the
 * phase of the planted foot, then blend into the slide's push-off. */
export function joinRun(
  group: Object3D,
  model: Object3D,
  bones: ReadonlyMap<string, Bone>,
  { progress: p, mirror, stride }: Reach,
) {
  if (p < 0.19) {
    const joints = [
      "leftThigh",
      "leftShin",
      "leftFoot",
      "rightThigh",
      "rightShin",
      "rightFoot",
    ].map((n) => bones.get(n)!);
    const load = joints.map((b) => b.quaternion.clone());
    const weight = easeBetween(p, 0, 0.19);
    const y = model.scale.y * plantStride(bones, stride, false, mirror, model.scale.z);
    joints.forEach((joint, i) => joint.quaternion.slerp(load[i], weight));
    model.position.y = y + (model.position.y - y) * weight;
    // Blending leg rotations also changes the bottom of the rotating shoe.
    // Resolve the actual sole after blending, not just the end-pose height.
    const clearance = (foot: Bone) => {
      const point = group.worldToLocal(foot.getWorldPosition(new Vector3()));
      const m = foot.matrixWorld.elements;
      return point.y - soleHeight(m[5], -m[9]);
    };
    const floor = Math.min(clearance(joints[2]), clearance(joints[5]));
    model.position.y -= Math.min(0, floor);
  }
}
