import { type Bone, MathUtils, type Object3D, Quaternion, Vector3 } from "three";

import { soleHeight } from "./gait";
import { plantLeg } from "./plantLeg";

/** Shorten the last arm pump and open the glove in front of the lead knee. */
export function presentLowGlove(bones: ReadonlyMap<string, Bone>, mirror: boolean, reach: number) {
  const arm = bones.get(mirror ? "rightUpperArm" : "leftUpperArm")!.rotation;
  const forearm = bones.get(mirror ? "rightForearm" : "leftForearm")!.rotation;
  arm.x = MathUtils.lerp(arm.x, -0.41, 0.84 * reach);
  forearm.x = MathUtils.lerp(forearm.x, -0.46, reach);
}

/** Let the planted ankle take the load as the hips sink. A direct
 * crossfade of the two leg chains kicks the hips up at takeoff. */
export function lowCatchEntry(
  model: Object3D,
  bones: ReadonlyMap<string, Bone>,
  p: number,
  dive: boolean,
  mirror: boolean,
) {
  const { lerp, smoothstep } = MathUtils;
  const hips = bones.get("hips")!;
  const h = model.position.y / model.scale.y + hips.position.y;
  const lower = dive
    ? smoothstep(p, 0.11, 0.24) * (1 - smoothstep(p, 0.25, 0.3)) * Math.max(0, h - 0.76)
    : Math.max(0, h - lerp(0.89, 0.197, smoothstep(p, 0.078, 0.467))) *
      (1 - smoothstep(p, 0.365, 0.423));
  const drop = model.scale.y * lower;
  model.position.y -= drop;
  for (const side of ["left", "right"] as const) {
    const thigh = bones.get(side + "Thigh")!;
    const shin = bones.get(side + "Shin")!;
    const foot = bones.get(side + "Foot")!;
    const lead = (side === "left") !== mirror;
    const rise = dive ? smoothstep(p, 0.14, 0.302) : smoothstep(p, lead ? 0.159 : 0.178, 0.37);
    const lift = Math.sin(Math.PI * rise) * (lead ? 0.075 : 0.04);
    if (drop + lift < 0.000001) continue;
    const pose = hips.quaternion
      .clone()
      .multiply(thigh.quaternion)
      .multiply(shin.quaternion)
      .multiply(foot.quaternion);
    const point = foot.getWorldPosition(new Vector3());
    point.y += drop + lift;
    if (!dive && !lead) {
      // Push off the toe before drawing the rear cleat under the hips.
      // Leaving it flat and high here folds the ankle against the shin.
      const tuck = smoothstep(p, 0.165, 0.232) * (1 - smoothstep(p, 0.3, 0.375));
      const pitch = 0.84 * (1 - smoothstep(p, 0.207, 0.291));
      const sole = soleHeight(Math.cos(pitch), Math.sin(pitch));
      const group = model.parent!;
      group.worldToLocal(point);
      point.z += 0.18 * tuck * model.scale.z;
      point.y = lerp(point.y, model.scale.y * (sole + 0.037), tuck);
      group.localToWorld(point);
      pose.slerp(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), pitch), tuck);
    }
    const pole = shin.getWorldPosition(new Vector3());
    pole.y += drop + lift;
    plantLeg(hips, thigh, shin, foot, point, pole, pose);
  }
}
