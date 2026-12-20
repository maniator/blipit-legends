import { type Bone, MathUtils, type Object3D, Quaternion, Vector3 } from "three";

import { soleHeight, soleProfile } from "./gait";
import { plantLeg } from "./plantLeg";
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
  if (p < 0.035 || p >= 1) return;
  const hips = bones.get("hips")!;
  const seated = smoothstep(p, 0.425, 0.49) * (1 - smoothstep(p, 0.58, 0.69));
  const h = model.position.y / model.scale.y + hips.position.y;
  // Move the chest over the supporting knee while keeping the gaze up.
  // Cap the pelvis through the last stride and join the seated pose
  // before the glove locks to the ball.
  const load = smoothstep(p, 0.055, 0.205) * (1 - smoothstep(p, 0.228, 0.391));
  bones.get("spine")!.rotation.x += 0.22 * load;
  bones.get("neck")!.rotation.x -= 0.18 * load;
  const height = lerp(0.865, 0.075, smoothstep(p, 0.038, 0.558));
  // The outgoing stride may still be near its apex at the first
  // slide frame. Ease into the height limit before bending the knees.
  const entry = smoothstep(p, 0.035, 0.102) * (1 - smoothstep(p, 0.402, 0.425));
  const lower = model.scale.y * (0.05 * seated + Math.max(0, h - height) * entry);
  if (!lower && p < 0.2) return;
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
    const weight = smoothstep(p, 0.2, lead ? 0.295 : 0.35) * (1 - smoothstep(p, 0.97, 1));
    const extend = smoothstep(p, 0.198, 0.418);
    const pitch = lead ? -1.45 * (1 - step) * extend : 0.59 * (1 - smoothstep(p, 0.226, 0.43));
    const y =
      soleHeight(Math.cos(pitch), Math.sin(pitch)) +
      0.086 * lift +
      (lead ? 0 : 0.034 * (1 - smoothstep(p, 0.37, 0.45)));
    const start = lead ? lerp(0.37, 0.816, extend) : lerp(0.47, 0.206, smoothstep(p, 0.49, 0.625));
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
    if (!lead && p > 0.16 && p < 0.31) {
      // Roll the heel over the front studs. A flat sole here folds
      // the ankle against the shin as the knee passes over the foot.
      const [depth, length] = soleProfile[soleProfile.length - 1];
      const push = smoothstep(p, 0.16, 0.238) * (1 - smoothstep(p, 0.24, 0.31));
      const toe = 0.61 * push;
      const c = Math.cos(toe);
      const s = Math.sin(toe);
      group.worldToLocal(point);
      const liftOff = 0.01 * smoothstep(p, 0.203, 0.238) * (1 - smoothstep(p, 0.25, 0.296));
      point.y += model.scale.y * (soleHeight(c, s) - soleHeight(1, 0) + liftOff);
      point.z += model.scale.z * (length * (1 - c) + depth * s);
      group.localToWorld(point);
      pose.premultiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), toe));
    }
    point.lerp(group.localToWorld(target), weight);
    const open =
      0.85 *
      smoothstep(p, 0.54, 0.63) *
      (1 - smoothstep(p, lead ? 0.72 : 0.63, lead ? 0.79 : 0.71));
    const knee = group.localToWorld(
      new Vector3(sign * (0.5 + 0.39 * open), 0.58 - 0.16 * open, 0.84 - 0.22 * open),
    );
    const pole = shin.getWorldPosition(new Vector3()).lerp(knee, weight);
    plantLeg(hips, thigh, shin, foot, point, pole, pose);
  }
}
