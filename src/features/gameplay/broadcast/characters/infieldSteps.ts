import { type Bone, MathUtils, type Object3D, Quaternion, Vector3 } from "three";

import { GATHER_SHARE } from "../model/actionClock";
import { infieldScoop } from "../model/infieldSteps";
import type { AnimatedPlayer, PursuitSteps } from "../model/types";
import { solveLimb } from "./grip";
import { stanceOffsets } from "./pursuitStride";
import { backFoot, leadFoot } from "./returnThrow";

const up = new Vector3(0, 1, 0);
const { smoothstep, lerp } = MathUtils;
type Gather = NonNullable<NonNullable<AnimatedPlayer["defense"]>["infieldGather"]>;

/** Carry the pocket ahead of the knees on a shuffle. Keep the eyes up
 * as the torso inclines, leaving a little counter-swing for balance. */
export function carryGrounder(
  bones: ReadonlyMap<string, Bone>,
  mirror: boolean,
  { shuffle: weight = 0, settle, roller, barehand }: PursuitSteps,
) {
  const lower = roller ?? settle;
  bones.get("spine")!.rotation.x += 0.24 * weight;
  bones.get("neck")!.rotation.x -= 0.24 * weight;
  for (const side of ["left", "right"] as const) {
    const glove = (side === "left") !== mirror;
    const arm = bones.get(side + "UpperArm")!.rotation;
    const forearm = bones.get(side + "Forearm")!.rotation;
    arm.x -= (glove ? 0.59 : 0.38) * weight;
    forearm.x -= (glove ? 0.43 : 0.39) * weight;
    if (glove || barehand) {
      // Swing outside the thigh, then bring the web forward as the
      // final strides shorten. Don't swing back through the rising knee.
      const sign = side === "left" ? 1 : -1;
      arm.x = lerp(arm.x, -0.55, lower);
      arm.y = lerp(arm.y, -sign * 0.16, lower);
      arm.z = lerp(arm.z, -sign * 0.42, lower);
      forearm.x = lerp(forearm.x, -0.42, lower);
    }
  }
}

/** Turn the shoulder over the lead knee, keeping the eyes on the hop.
 * The legs are solved against their existing prints after the turn. */
export function reachBackhand(bones: ReadonlyMap<string, Bone>, mirror: boolean, weight: number) {
  const sign = mirror ? -1 : 1;
  const hips = bones.get("hips")!;
  hips.rotation.x += 0.21 * weight;
  hips.rotateOnWorldAxis(up, -sign * 0.89 * weight);
  bones.get("neck")!.rotation.y += sign * 0.71 * weight;
}

/** Step under the body with the throwing-side foot. Hold it down
 * through the pivot until the stride foot braces for the release. */
export function gatherGrounder(
  group: Object3D,
  model: Object3D,
  bones: ReadonlyMap<string, Bone>,
  mirror: boolean,
  { plant, facing, turn, gather, finish, sidearm }: Gather,
) {
  const hips = bones.get("hips")!;
  const { width, z, yaw } = infieldScoop;
  const spread = infieldScoop.spread * (1 - smoothstep(gather, 0.1, 0.5));
  for (const side of ["left", "right"] as const) {
    const sign = side === "left" ? 1 : -1;
    const lead = (side === "left") !== mirror;
    const shift = lead
      ? smoothstep(gather, GATHER_SHARE, 0.76)
      : smoothstep(gather, 0.035, GATHER_SHARE);
    const blend = lead ? 0 : smoothstep(gather, 0.76, 1);
    const heading = facing + turn * shift * (lead ? 1 : sidearm ? 0.84 : 0.6);
    const lift =
      (lead ? (sidearm ? 0.16 : 0.095) : 0.069) * Math.sin(Math.PI * shift) +
      0.073 * Math.sin(Math.PI * blend);
    // A sidearm throw carries the hips forward. Set the back cleat
    // further up the line to keep the knee bent until the stride lands.
    const forward = lead ? (sidearm ? leadFoot.z : 0.293) : sidearm ? 0.23 : -0.06;
    const thigh = bones.get(side + "Thigh")!;
    const shin = bones.get(side + "Shin")!;
    const foot = bones.get(side + "Foot")!;
    const target = new Vector3(
      sign * lerp(width * model.scale.x, lead ? leadFoot.width : backFoot.width, shift),
      0.089 * model.scale.y + lift,
      lerp(z * model.scale.z, forward, shift),
    )
      .applyAxisAngle(up, heading)
      .add(new Vector3(...plant))
      .lerp(foot.getWorldPosition(new Vector3()), blend);
    const pole = group
      .localToWorld(new Vector3(sign * (0.36 + spread), 0.5, 0.9))
      .lerp(shin.getWorldPosition(new Vector3()), blend);
    const current = hips.quaternion
      .clone()
      .multiply(thigh.quaternion)
      .multiply(shin.quaternion)
      .multiply(foot.quaternion);
    const sole = new Quaternion()
      .setFromAxisAngle(up, heading - group.rotation.y + sign * yaw * (1 - shift))
      .slerp(current, blend);
    if (finish > 0) {
      // Land the trailing foot in its final print as it swings through.
      // Only then lift the lead cleat and draw it back under the hips.
      const recover = lead ? smoothstep(finish, 0.6, 1) : smoothstep(finish, 0.04, 0.58);
      const idle = stanceOffsets.idle;
      const point = new Vector3(sign * idle.width, 0.089, idle.z).multiply(model.scale);
      // A sidearm throw carries the root one metre past the pickup.
      if (sidearm) point.z += 1;
      point.applyAxisAngle(up, facing + turn).add(new Vector3(...plant));
      target.lerp(point, recover);
      if (lead) target.y += 0.07 * Math.sin(Math.PI * recover);
      sole.slerp(new Quaternion(), recover);
    }
    // Match pursuitStride and returnThrow on both sides of the exchange.
    // Preserving the authored twist just here snaps the thigh at the take.
    solveLimb(thigh, shin, foot, target, pole);
    foot.quaternion
      .copy(hips.quaternion)
      .multiply(thigh.quaternion)
      .multiply(shin.quaternion)
      .invert()
      .multiply(sole);
  }
}
