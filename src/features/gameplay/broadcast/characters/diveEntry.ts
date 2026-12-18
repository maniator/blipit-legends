import { type Bone, Euler, MathUtils, type Object3D, Quaternion } from "three";

import { locomotion } from "./gait";
import { joinRun } from "./slideEntry";

/** Feed the last actual stride into the push-off. Let the arm swing
 * give way to the reach before the fielder leaves the ground. */
export function enterDive(
  group: Object3D,
  model: Object3D,
  bones: ReadonlyMap<string, Bone>,
  mirror: boolean,
  phase: number,
  stride: number,
) {
  if (phase >= 0.14) return;
  joinRun(group, model, bones, { progress: (phase * 0.19) / 0.14, mirror, onBag: false, stride });
  const gait = locomotion(stride, false);
  const run = 1 - MathUtils.smoothstep(phase, 0, 0.14);
  const angle = new Euler();
  const rotation = new Quaternion();
  const sign = mirror ? -1 : 1;
  for (const side of ["left", "right"]) {
    const opposite = side === "left" ? "right" : "left";
    for (const part of ["UpperArm", "Forearm", "Hand"]) {
      const [x, y, z] = gait[(mirror ? opposite : side) + part] ?? [0, 0, 0];
      rotation.setFromEuler(angle.set(x, y * sign, z * sign));
      bones.get(side + part)!.quaternion.slerp(rotation, run);
    }
  }
}
