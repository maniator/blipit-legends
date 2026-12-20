import { type Bone, MathUtils, type Object3D, Quaternion, Vector3 } from "three";

import { soleHeight } from "./gait";
import { solveLimb } from "./grip";
import { animationPose, type BonePose, keyframes } from "./poses";

// The glove-side leg slides under the catch. Keep the other knee bent
// so it can take the weight on recovery. The actor mirrors both limbs.
const set = animationPose("idle", 0, "fielder");
const sink: BonePose = {
  ...set,
  hips: [-0.21, 0, 0.015],
  spine: [0.33, 0.07, 0],
  neck: [-0.16, -0.05, 0],
  leftThigh: [-0.81, 0, 0.12],
  leftShin: [0.63, 0, 0],
  leftFoot: [0.15, 0, 0],
  rightThigh: [-0.93, 0, -0.16],
  rightShin: [1.66, 0, 0],
  rightFoot: [-0.52, 0, 0],
};
const extend: BonePose = {
  ...set,
  hips: [-0.69, 0, 0],
  spine: [0.49, 0.12, 0],
  upperChest: [0.24, -0.08, -0.07],
  neck: [-0.07, 0, 0.04],
  leftThigh: [-0.886, 0, 0.055],
  leftShin: [0.095, 0, 0],
  rightThigh: [-1.63, 0, -0.39],
  rightShin: [1.69, 0, 0],
  rightFoot: [0.53, 0, 0],
};
const tuck: BonePose = {
  ...extend,
  hips: [-0.35, 0.09, 0],
  spine: [0.39, 0, 0],
  leftThigh: [-1.63, 0, 0.27],
  leftShin: [1.26, 0, 0],
  leftFoot: [0.54, 0, 0],
  rightThigh: [-2.04, 0, -0.51],
  rightShin: [2.26, 0, 0],
  rightFoot: [0.07, 0, 0],
};
const brace: BonePose = {
  ...set,
  hips: [0.37, 0.06, 0],
  spine: [0.27, 0, 0],
  neck: [-0.51, 0, 0],
  leftThigh: [-1.94, 0, 0.24],
  leftShin: [1.94, 0, 0],
  leftFoot: [-0.37, 0, 0],
  rightThigh: [-2.19, 0, -0.36],
  rightShin: [2.45, 0, 0],
  rightFoot: [-0.63, 0, 0],
};

export function slidingCatch(progress: number) {
  return keyframes(
    [
      [0, set],
      [0.23, sink],
      [0.48, extend],
      [0.58, extend],
      [0.69, tuck],
      [0.78, brace],
      [1, set],
    ],
    progress,
  );
}

/** Let the whole body skid to a stop. Bring one shoe underneath the
 * hips at a time so the other can bear weight without sliding back. */
export function plantSlidingCatch(
  group: Object3D,
  model: Object3D,
  bones: ReadonlyMap<string, Bone>,
  p: number,
  mirror: boolean,
) {
  const { lerp, smoothstep } = MathUtils;
  const weight = smoothstep(p, 0.425, 0.49) * (1 - smoothstep(p, 0.97, 1));
  if (!weight) return;
  const hips = bones.get("hips")!;
  const seated = weight * (1 - smoothstep(p, 0.58, 0.69));
  const lower = 0.05 * model.scale.y * seated;
  model.position.y -= lower;
  bones.get("spine")!.rotation.z += (mirror ? -1 : 1) * 0.15 * seated;
  // The rising mitt passes eye level on shorter builds. Keep the chin
  // clear of the web without adding the full brace tilt to the gaze.
  const chin =
    smoothstep(p, 0.73, 0.78) *
    (1 - smoothstep(p, 0.78, 0.855)) *
    (1 - smoothstep(model.scale.y, 1, 1.1));
  const neck = bones.get("neck")!;
  neck.rotation.x += 0.34 * chin;
  neck.rotation.z += (mirror ? -1 : 1) * 0.12 * chin;
  for (const side of ["left", "right"] as const) {
    const lead = (side === "left") !== mirror;
    const sign = side === "left" ? 1 : -1;
    const thigh = bones.get(side + "Thigh")!;
    const shin = bones.get(side + "Shin")!;
    const foot = bones.get(side + "Foot")!;
    const step = lead ? smoothstep(p, 0.61, 0.77) : smoothstep(p, 0.77, 0.91);
    const lift = Math.sin(Math.PI * step);
    const pitch = lead ? -1.45 * (1 - step) : 0;
    const y = soleHeight(Math.cos(pitch), Math.sin(pitch)) + 0.086 * lift;
    const start = lead ? 0.816 : lerp(0.47, 0.206, smoothstep(p, 0.49, 0.625));
    const target = new Vector3(
      sign * (lerp(lead ? 0.244 : 0.327, 0.196, step) + 0.102 * lift),
      y,
      lerp(start, 0.02, step),
    ).multiply(model.scale);
    const pose = hips.quaternion.clone().multiply(thigh.quaternion).multiply(shin.quaternion);
    pose
      .multiply(foot.quaternion)
      .slerp(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), pitch), weight);
    const point = foot.getWorldPosition(new Vector3());
    point.y += lower;
    point.lerp(group.localToWorld(target), weight);
    const open =
      0.85 *
      smoothstep(p, 0.54, 0.63) *
      (1 - smoothstep(p, lead ? 0.72 : 0.63, lead ? 0.79 : 0.71));
    const knee = group.localToWorld(
      new Vector3(sign * (0.5 + 0.39 * open), 0.58 - 0.16 * open, 0.84 - 0.22 * open),
    );
    const pole = shin.getWorldPosition(new Vector3()).lerp(knee, weight);
    solveLimb(thigh, shin, foot, point, pole);
    foot.quaternion
      .copy(hips.quaternion)
      .multiply(thigh.quaternion)
      .multiply(shin.quaternion)
      .invert()
      .multiply(pose);
  }
}
