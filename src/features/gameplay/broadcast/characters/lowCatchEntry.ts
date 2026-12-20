import { type Bone, MathUtils, type Object3D, Vector3 } from "three";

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
export function diveEntry(
  model: Object3D,
  bones: ReadonlyMap<string, Bone>,
  p: number,
  mirror: boolean,
) {
  const { smoothstep } = MathUtils;
  const hips = bones.get("hips")!;
  const h = model.position.y / model.scale.y + hips.position.y;
  const lower = smoothstep(p, 0.11, 0.24) * (1 - smoothstep(p, 0.25, 0.3)) * Math.max(0, h - 0.76);
  const drop = model.scale.y * lower;
  model.position.y -= drop;
  for (const side of ["left", "right"] as const) {
    const thigh = bones.get(side + "Thigh")!;
    const shin = bones.get(side + "Shin")!;
    const foot = bones.get(side + "Foot")!;
    const lead = (side === "left") !== mirror;
    const rise = smoothstep(p, 0.14, 0.302);
    const lift = Math.sin(Math.PI * rise) * (lead ? 0.075 : 0.04);
    if (drop + lift < 0.000001) continue;
    const pose = hips.quaternion
      .clone()
      .multiply(thigh.quaternion)
      .multiply(shin.quaternion)
      .multiply(foot.quaternion);
    const point = foot.getWorldPosition(new Vector3());
    point.y += drop + lift;
    const pole = shin.getWorldPosition(new Vector3());
    pole.y += drop + lift;
    plantLeg(hips, thigh, shin, foot, point, pole, pose);
  }
}
