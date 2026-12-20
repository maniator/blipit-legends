import { type Bone, MathUtils, type Object3D, Quaternion, Vector3 } from "three";

import type { AnimatedPlayer } from "../model/types";
import { solveLimb } from "./grip";
import { stanceOffsets } from "./pursuitStride";
import { backFoot, leadFoot } from "./returnThrow";

const { lerp, smoothstep } = MathUtils;
const up = new Vector3(0, 1, 0);
type Pivot = NonNullable<NonNullable<AnimatedPlayer["defense"]>["returnPivot"]>;

/** Keep the glove-side cleat down while loading a straight return.
 * Only a reverse turn off the wall needs the extra opening step.
 * Join the rest of the throwing motion while each shoe is in the air. */
export function returnPivot(
  group: Object3D,
  model: Object3D,
  bones: ReadonlyMap<string, Bone>,
  mirror: boolean,
  { center, facing, turn, gather }: Pivot,
) {
  const hips = bones.get("hips")!;
  const reverse = Math.abs(turn) > Math.PI / 2;
  for (const side of ["left", "right"] as const) {
    const lead = (side === "left") !== mirror;
    const blend = lead ? smoothstep(gather, 0.64, 0.8) : smoothstep(gather, 0.76, 0.85);
    const uncoil = lead ? blend : smoothstep(gather, 0.79, 0.97);
    if (uncoil === 1) continue;
    const move = lead
      ? reverse
        ? smoothstep(gather, 0.01, 0.22)
        : 0
      : smoothstep(gather, reverse ? 0.22 : 0.08, reverse ? 0.49 : 0.38);
    const heading = facing + turn * move * (lead ? 0.44 : 1);
    const sign = side === "left" ? 1 : -1;
    const thigh = bones.get(side + "Thigh")!;
    const shin = bones.get(side + "Shin")!;
    const foot = bones.get(side + "Foot")!;
    const origin = stanceOffsets.scoop;
    const x = lerp(origin.width * model.scale.x, lead ? 0.22 : backFoot.width, move);
    const z = lerp(origin.z * model.scale.z, lead ? 0 : backFoot.z, move);
    const stride = lead ? smoothstep(gather, 0.49, 0.82) : 0;
    const lift =
      (reverse ? 0.105 : 0.058) * Math.sin(Math.PI * move) + 0.16 * Math.sin(Math.PI * stride);
    const target = new Vector3(sign * x, 0, z).applyAxisAngle(up, heading);
    if (stride) {
      const land = new Vector3(sign * leadFoot.width, 0, leadFoot.z).applyAxisAngle(
        up,
        facing + turn,
      );
      target.lerp(land, stride);
    }
    target.y = 0.089 * model.scale.y + lift;
    target.add(new Vector3(...center)).lerp(foot.getWorldPosition(new Vector3()), blend);
    const pole = group
      .localToWorld(new Vector3(sign * 0.36, 0.5, 0.9))
      .lerp(shin.getWorldPosition(new Vector3()), blend);
    const current = hips.quaternion
      .clone()
      .multiply(thigh.quaternion)
      .multiply(shin.quaternion)
      .multiply(foot.quaternion);
    // Each foot opens slightly away from its knee. Without the toe-out
    // the bracing foot can point across the other leg on a reverse turn.
    const open = facing + (turn * (lead ? 0.42 : 0.8) + sign * 0.2) * move;
    const yaw = lerp(open, facing + turn, stride);
    const sole = new Quaternion()
      .setFromAxisAngle(up, yaw - group.rotation.y)
      .slerp(current, uncoil);
    solveLimb(thigh, shin, foot, target, pole);
    foot.quaternion
      .copy(hips.quaternion)
      .multiply(thigh.quaternion)
      .multiply(shin.quaternion)
      .invert()
      .multiply(sole);
  }
}
