import { type Bone, type Object3D, Vector3 } from "three";

import { easeBetween } from "../model/pitchMotion";
import { plantStride, soleHeight } from "./gait";

export interface Reach {
  progress: number;
  mirror: boolean;
  onBag: boolean;
  hook?: boolean;
  stride: number;
}

/** An ankle and knee can agree in position while the shin is still
 * twisted. Blend all three rotations from this frame's underlying pose. */
export function joinPlant(thigh: Bone, shin: Bone, ankle: Bone, weight: number) {
  if (weight >= 1) return;
  const upper = thigh.quaternion.clone(),
    lower = shin.quaternion.clone(),
    boot = ankle.quaternion.clone();
  return () => {
    thigh.quaternion.slerp(upper, 1 - weight);
    shin.quaternion.slerp(lower, 1 - weight);
    ankle.quaternion.slerp(boot, 1 - weight);
  };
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
