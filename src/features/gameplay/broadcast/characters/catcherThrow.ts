import { type Bone, MathUtils, type Object3D, Quaternion, Vector3 } from "three";

import { BOX_DIRT, DEFENSE } from "../model/field";
import type { HandTargets, Vec3 } from "../model/types";
import { solveLimb } from "./grip";

/** Get the chest behind a low or backhand reception before solving the arm.
 * The knees and cleats stay in their original squat. */
export function receivePitch(
  bones: ReadonlyMap<string, Bone>,
  mirror: boolean,
  [x, y]: Vec3,
  load = 0,
) {
  // Carry the last bit of receiving lean into the replacement step.
  const lean = 1 - MathUtils.smoothstep(load, 0, 0.25);
  if (!lean) return;
  const sign = mirror ? -1 : 1;
  const backhand = MathUtils.smoothstep(-x * sign, 0, 0.23);
  const low = MathUtils.smoothstep(0.91 - y, 0, 0.29);
  // Rolling across the plate lifts the glove shoulder. Fold forward on low
  // backhands to keep the wrist in reach, countering at the neck to track the pitch.
  const fold = 0.17 * low * backhand;
  const spine = bones.get("spine")!;
  spine.rotation.x += (0.19 * low + fold) * lean;
  spine.rotation.z += sign * 0.22 * backhand * lean;
  const neck = bones.get("neck")!;
  neck.rotation.z -= sign * 0.14 * backhand * lean;
  neck.rotation.x -= (0.11 * low + fold) * lean;
}

const up = new Vector3(0, 1, 0);

/** Ground the squat without moving the chest or the glove. During the
 * pop the shoe marks stay in field space through the turn to third. */
export function plantCatcher(
  group: Object3D,
  model: Object3D,
  bones: ReadonlyMap<string, Bone>,
  mirror: boolean,
  feet: HandTargets["pop"],
) {
  const hips = bones.get("hips")!;
  const scale = model.scale;
  if (feet) {
    model.position.y += (scale.y * (feet.hip - hips.position.y) - model.position.y) * feet.load;
    // The exchange and release are field-space marks. Stay down an
    // extra beat on the tall builds, and drive up on the shorter ones.
    model.position.y -= Math.max(0, scale.y - 1.04) * 0.5 * feet.replace * (1 - feet.stride);
    model.position.y += Math.max(0, 1.022 - scale.y) * 0.8 * feet.stride;
  }
  for (const lead of [true, false]) {
    const left = lead !== mirror;
    const side = left ? 1 : -1;
    const prefix = left ? "left" : "right";
    const thigh = bones.get(prefix + "Thigh")!,
      shin = bones.get(prefix + "Shin")!,
      foot = bones.get(prefix + "Foot")!;
    const point = new Vector3(side * 0.275 * scale.x, BOX_DIRT + 0.089 * scale.y, 0.06 * scale.z);
    let yaw = side * 0.24;
    if (feet) {
      point.add(new Vector3(...DEFENSE.C));
      const weight = lead ? feet.stride : feet.replace;
      const [x, lift, z] = lead ? feet.lead : feet.trail;
      point.x = MathUtils.lerp(point.x, x, weight);
      point.z = MathUtils.lerp(point.z, z, weight);
      point.y += lift;
      yaw = MathUtils.lerp(yaw, feet.angle + (lead ? 0 : side * 0.44), weight) - group.rotation.y;
    } else {
      group.localToWorld(point);
    }
    const pole = group.localToWorld(new Vector3(side * 0.44, 0.44, 0.9));
    solveLimb(thigh, shin, foot, point, pole);
    foot.quaternion
      .copy(hips.quaternion)
      .multiply(thigh.quaternion)
      .multiply(shin.quaternion)
      .invert()
      .multiply(new Quaternion().setFromAxisAngle(up, yaw));
  }
}
