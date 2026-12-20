import { type Bone, MathUtils, type Object3D, Quaternion, Vector3 } from "three";

import { soleHeight } from "./gait";
import { plantLeg } from "./plantLeg";

/** Once the prone slide stops, drive off the trailing toe until the
 * glove-side foot plants. Bring the free leg through as the hips rise. */
export function diveRecovery(
  group: Object3D,
  model: Object3D,
  bones: ReadonlyMap<string, Bone>,
  p: number,
  mirror: boolean,
) {
  const { lerp, smoothstep } = MathUtils;
  if (p <= 0.612 || p >= 1) return;
  const hips = bones.get("hips")!;
  const settle = 1 - smoothstep(p, 0.99, 1);
  for (const side of ["left", "right"] as const) {
    const lead = (side === "left") !== mirror;
    const reach = lead ? smoothstep(p, 0.694, 0.735) : smoothstep(p, 0.612, 0.67);
    const sign = side === "left" ? 1 : -1;
    const thigh = bones.get(side + "Thigh")!;
    const shin = bones.get(side + "Shin")!;
    const foot = bones.get(side + "Foot")!;
    const step = lead ? 1 : smoothstep(p, 0.75, 0.944);
    const lift = Math.sin(Math.PI * (lead ? reach : smoothstep(p, 0.75, 0.955)));
    const pitch = lead ? 0 : 1.32 * (1 - smoothstep(p, 0.83, 0.955));
    const target = new Vector3(
      sign * (lerp(0.252, 0.197, step) + (lead ? 0 : 0.067 * lift)),
      soleHeight(Math.cos(pitch), Math.sin(pitch)) + (lead ? 0.086 : 0.068) * lift,
      lerp(-0.67, 0.02, step),
    ).multiply(model.scale);
    const weight = reach * settle;
    if (lead && reach < 1) foot.rotateX(0.47 * smoothstep(p, 0.612, 0.66));
    if (!weight) continue;
    const pose = hips.quaternion.clone().multiply(thigh.quaternion).multiply(shin.quaternion);
    pose
      .multiply(foot.quaternion)
      .slerp(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), pitch), weight);
    const point = foot.getWorldPosition(new Vector3()).lerp(group.localToWorld(target), weight);
    if (!lead) point.y += 0.033 * Math.sin(Math.PI * reach) * model.scale.y;
    const pole = shin.getWorldPosition(new Vector3());
    if (!lead) {
      // Open the knee briefly while the palm and toe share the load.
      // The straight-ahead bend buries the trouser knee in the grass.
      const brace = smoothstep(p, 0.625, 0.665) * (1 - smoothstep(p, 0.665, 0.713));
      pole.lerp(group.localToWorld(new Vector3(sign * 0.46, 0.21, 0.06)), 0.18 * brace);
      pole.lerp(
        group.localToWorld(new Vector3(sign * 0.385, 0.4, 0.72)),
        smoothstep(p, 0.79, 0.87) * settle,
      );
    }
    plantLeg(hips, thigh, shin, foot, point, pole, pose);
  }
}
