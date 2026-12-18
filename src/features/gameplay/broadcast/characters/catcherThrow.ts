import { type Bone, MathUtils, type Object3D, Vector3 } from "three";

import type { HandTargets, Vec3 } from "../model/types";
import { solveLimb } from "./grip";

/** Get the chest behind a low or backhand reception before solving the arm.
 * The knees and cleats stay in their original squat. */
export function receivePitch(bones: ReadonlyMap<string, Bone>, mirror: boolean, [x, y]: Vec3) {
  const sign = mirror ? -1 : 1;
  const backhand = MathUtils.smoothstep(-x * sign, 0, 0.23);
  const low = MathUtils.smoothstep(0.91 - y, 0, 0.29);
  // Rolling across the plate lifts the glove shoulder. Fold forward on low
  // backhands to keep the wrist in reach, countering at the neck to track the pitch.
  const fold = 0.17 * low * backhand;
  const spine = bones.get("spine")!;
  spine.rotation.x += 0.19 * low + fold;
  spine.rotation.z += sign * 0.22 * backhand;
  const neck = bones.get("neck")!;
  neck.rotation.z -= sign * 0.14 * backhand;
  neck.rotation.x -= 0.11 * low + fold;
}

/** Bring the rear cleat under the hips before the glove-side stride.
 * The plant is in field space, so rotating to third cannot drag both shoes. */
export function plantCatcher(
  group: Object3D,
  model: Object3D,
  bones: ReadonlyMap<string, Bone>,
  mirror: boolean,
  feet: NonNullable<HandTargets["pop"]>,
) {
  const hips = bones.get("hips")!;
  model.position.y += (model.scale.y * (feet.hip - hips.position.y) - model.position.y) * feet.load;
  for (const lead of [true, false]) {
    const left = lead !== mirror;
    const prefix = left ? "left" : "right";
    const thigh = bones.get(prefix + "Thigh")!,
      shin = bones.get(prefix + "Shin")!,
      foot = bones.get(prefix + "Foot")!;
    const weight = lead ? feet.stride : feet.load;
    const point = foot.getWorldPosition(new Vector3());
    const plant = new Vector3(...(lead ? feet.lead : feet.trail));
    const pole = group.localToWorld(new Vector3(left ? 0.37 : -0.37, 0.44, 0.9));
    const step = point.clone().lerp(plant, weight);
    step.y = Math.max(step.y, 0.088 * model.scale.y);
    solveLimb(thigh, shin, foot, step, pole);
    const sole = hips.quaternion
      .clone()
      .multiply(thigh.quaternion)
      .multiply(shin.quaternion)
      .invert();
    foot.quaternion.slerp(sole, feet.load);
  }
}
