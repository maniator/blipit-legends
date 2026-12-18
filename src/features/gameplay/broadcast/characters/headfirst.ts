import { type Bone, type Object3D, Vector3 } from "three";

import { easeBetween } from "../model/pitchMotion";
import { prone } from "./dive";
import { locomotion, plantStride, soleHeight } from "./gait";
import { facePalm, solveArm, solveLimb } from "./grip";
import { type BonePose, keyframes } from "./poses";

// Load the front knee and push off the other toe before extending.
// The hands and shoulders lead. Keep the legs trailing through contact,
// then bring a knee underneath the pelvis to push back up.
const push: BonePose = {
  hips: [0.72, 0.03, -0.065],
  upperChest: [0.19, 0, 0],
  neck: [-0.67, 0, 0],
  leftThigh: [-1.58, 0, 0.18],
  leftShin: [1.28, 0, 0],
  leftFoot: [-0.36, 0, 0],
  rightThigh: [0.37, 0, -0.11],
  rightShin: [0.57, 0, 0],
  rightFoot: [-0.86, 0, 0],
  leftUpperArm: [-1.04, 0, 0.2],
  leftForearm: [-0.58, 0, 0],
  rightUpperArm: [-0.49, 0, -0.17],
  rightForearm: [-0.72, 0, 0],
};
const flat: BonePose = {
  ...prone.extended,
  hips: [1.36, -0.035, 0.025],
  neck: [-0.67, 0, 0],
  upperChest: [-0.085, 0, -0.055],
  leftThigh: [0.12, 0, 0.065],
  rightThigh: [0.22, 0, -0.09],
  leftShin: [0.32, 0, 0],
  rightShin: [0.55, 0, 0],
};
export function headfirstPose(progress: number, stride: number) {
  const gait = locomotion(stride, false);
  const standing: BonePose = {
    leftUpperArm: [0, 0, -0.48],
    rightUpperArm: [0, 0, 0.48],
    leftForearm: [0.18, 0, 0],
    rightForearm: [0.18, 0, 0],
  };
  const rise = {
    ...standing,
    hips: [0.29, 0, 0] as const,
    neck: [-0.28, 0, 0] as const,
    leftThigh: prone.rise.leftThigh,
    leftShin: prone.rise.leftShin,
    leftFoot: prone.rise.leftFoot,
    rightThigh: prone.rise.rightThigh,
    rightShin: prone.rise.rightShin,
    rightFoot: prone.rise.rightFoot,
  };
  return keyframes(
    [
      [0, gait],
      [0.19, push],
      [0.46, prone.extended],
      [0.67, flat],
      [0.765, flat],
      [0.82, prone.brace],
      [0.87, prone.tuck],
      [0.89, prone.transfer],
      [0.915, prone.step],
      [0.946, prone.drive],
      [0.967, rise],
      [1, standing],
    ],
    progress,
  );
}

interface Reach {
  progress: number;
  mirror: boolean;
  onBag: boolean;
  stride: number;
}

/** The group travels along the runner's path and comes to rest at the
 * hand contact. Offset the torso behind the reach, then move it forward
 * under the planted arm. Never drag the whole athlete by the ankles. */
export function reachBase(
  group: Object3D,
  model: Object3D,
  bones: ReadonlyMap<string, Bone>,
  { progress: p, mirror, onBag, stride }: Reach,
) {
  const sign = mirror ? -1 : 1;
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
  const reach = easeBetween(p, 0.09, 0.55);
  const recover = easeBetween(p, 0.81, 0.984);
  const release = easeBetween(p, 0.91, 0.954);
  const plant = reach * (1 - release);
  model.position.z = -model.scale.z * 0.985 * reach * (1 - recover);
  model.position.x = -sign * 0.107 * reach * (1 - recover);
  if (onBag && p > 0.86) {
    // Transfer contact from the palm to the instep before pushing upright.
    const side = mirror ? "right" : "left";
    const ankle = bones.get(side + "Foot")!;
    const thigh = bones.get(side + "Thigh")!,
      calf = bones.get(side + "Shin")!;
    const foot = group.localToWorld(new Vector3(sign * 0.105, 0.202, -0.07));
    const weight = easeBetween(p, 0.86, 0.906);
    const anchor = ankle.getWorldPosition(new Vector3()).lerp(foot, weight);
    const knee = group.localToWorld(new Vector3(sign * 0.44, 0.54, 0.31));
    solveLimb(thigh, calf, ankle, anchor, knee);
    const base = bones
      .get("hips")!
      .quaternion.clone()
      .multiply(thigh.quaternion)
      .multiply(calf.quaternion)
      .invert();
    ankle.quaternion.slerp(base, weight);
  }
  if (!plant) return;
  const forward = group.getWorldDirection(new Vector3());
  for (const side of ["left", "right"] as const) {
    const lead = (side === "right") === mirror;
    const shoulder = bones.get(side + "UpperArm")!,
      wrist = bones.get(side + "Hand")!;
    const point = group.worldToLocal(shoulder.getWorldPosition(new Vector3()));
    const height = lead && onBag ? 0.148 : 0.079;
    const target = new Vector3(
      lead ? sign * 0.03 : point.x - sign * 0.035,
      height,
      lead ? -0.075 : point.z + 0.26 - 0.18 * easeBetween(p, 0.7, 0.85),
    );
    const pole = new Vector3(
      point.x + (lead ? sign : -sign) * 0.32,
      point.y + 0.04,
      point.z + 0.025,
    );
    const hand = wrist.getWorldPosition(new Vector3()).lerp(group.localToWorld(target), plant);
    solveArm(bones, side, hand, group.localToWorld(pole));
    const neutral = wrist.quaternion.clone();
    facePalm(bones, side, new Vector3(0, -1, 0), forward);
    wrist.quaternion.slerp(neutral, 1 - plant);
  }
}
