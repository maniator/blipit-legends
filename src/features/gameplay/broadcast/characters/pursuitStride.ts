import { type Bone, Euler, MathUtils, type Object3D, Quaternion, Vector3 } from "three";

import { infieldScoop } from "../model/infieldSteps";
import type { Footprint, PursuitSteps } from "../model/types";
import { catchLeap } from "./catchLeap";
import type { PitchLanding } from "./delivery";
import { soleHeight } from "./gait";
import { solveLimb } from "./grip";

const { lerp, smoothstep } = MathUtils;
const up = new Vector3(0, 1, 0);

// Match the exported rig's ankle offsets in the split step, neutral
// stance and bottom of the pickup so the next pose inherits both feet.
export const stanceOffsets = {
  ready: { width: 0.35, z: 0 },
  idle: { width: 0.196, z: 0.019 },
  scoop: { width: 0.243, z: -0.032 },
};

/** Drive the knees from the two field-space prints. The model can be
 * scaled differently in all three axes and opens its hips into the
 * pickup, so work in model space only after placing each ankle. */
export function pursuitStride(
  group: Object3D,
  model: Object3D,
  bones: ReadonlyMap<string, Bone>,
  steps: PursuitSteps,
  scoop?: number,
  landing?: PitchLanding,
) {
  const hips = bones.get("hips")!;
  const { phase, shuffle = 0 } = steps;
  const scale = model.scale;
  const leap =
    steps.leap && catchLeap(steps.leap, { group, scale, phase, leftFirst: steps.leftFirst });
  function ankle({ position, heading, stance, speed, side = 0 }: Footprint, sign: number) {
    // Widen lateral shuffles, narrow the track in a full sprint.
    const print =
      stance === "scoop" && steps.infield ? infieldScoop : stance && stanceOffsets[stance];
    const width = print ? print.width : 0.165 - speed * 0.1 + 0.12 * side;
    const z = print?.z ?? 0;
    const point = new Vector3(sign * width * scale.x, 0, z * scale.z);
    point.applyAxisAngle(up, heading).add(new Vector3(...position));
    return group.worldToLocal(point).divide(scale);
  }

  const stride = 0.868 - 0.024 * Math.cos(2 * Math.PI * phase);
  let height =
    scoop !== undefined
      ? hips.position.y + model.position.y / scale.y
      : lerp(lerp(stride, 0.928, steps.reach), 0.945, steps.settle);
  if (steps.infield) {
    // Stay loaded for the shuffle. Start lowering the hips before the
    // braking cleat lands so a long reach cannot jerk the torso down.
    const bob = 0.017 * Math.sin(Math.PI * phase) ** 2;
    height = Math.min(
      height,
      0.841 +
        (bob - 0.044) * smoothstep(phase, 0, 1.5) -
        0.14 * steps.settle -
        0.08 * shuffle * (1 - steps.settle),
    );
  }
  if (leap) height = lerp(height, leap.hip, leap.blend);
  const legs = (["left", "right"] as const).map((side) => {
    const { from, to, swing } = steps[side];
    const thigh = bones.get(side + "Thigh")!;
    const shin = bones.get(side + "Shin")!;
    const foot = bones.get(side + "Foot")!;
    const sign = side === "left" ? 1 : -1;
    // Bring the ankle under the knee a little sooner on toe-off and
    // keep it there later on landing, before straightening for contact.
    const u = Math.PI * swing;
    const weight = smoothstep(swing, 0, 1) + 0.065 * Math.sin(u) ** 2 * Math.cos(u);
    const start = landing && from.stance === "ready" ? landing[side] : undefined;
    const first = start
      ? group.worldToLocal(new Vector3(start.x, 0, start.z)).divide(scale)
      : ankle(from, sign);
    const point = first.lerp(ankle(to, sign), weight);
    const heading = start?.heading ?? from.heading;
    const delta = to.heading - heading;
    let yaw = heading + weight * Math.atan2(Math.sin(delta), Math.cos(delta)) - group.rotation.y;
    if (steps.infield && to.stance === "scoop")
      yaw += sign * infieldScoop.yaw * (from.stance === "scoop" ? 1 : weight);
    const speed = lerp(from.speed, to.speed, weight);
    const arc = smoothstep(swing, 0, 0.37) * smoothstep(1 - swing, 0, 0.37);
    point.x += sign * arc * Math.max(0, 0.09 - point.x * sign);
    let pitch = 0.88 * speed * smoothstep(swing, 0, 0.34) * smoothstep(1 - swing, 0.14, 0.66);
    const lift =
      from.stance === "idle" || from.stance === "scoop"
        ? 0
        : arc * (0.067 + speed * (0.11 + 0.015 * Math.cos(u)));
    pitch *= 1 - 0.62 * shuffle;
    point.y = soleHeight(Math.cos(pitch), Math.sin(pitch)) + lift * (1 - 0.58 * shuffle);
    if (leap) {
      const foot = leap.ankle(sign);
      point.lerp(foot.point, foot.weight);
      point.y += 0.2 * foot.weight * (1 - foot.weight);
      pitch = lerp(pitch, foot.pitch, foot.weight);
      yaw += Math.atan2(Math.sin(foot.yaw - yaw), Math.cos(foot.yaw - yaw)) * foot.weight;
    }
    // Keep a soft knee even when the stride reaches beyond the hips.
    const hip = thigh.position.clone().applyQuaternion(hips.quaternion).add(hips.position);
    const span = shin.position.length() + foot.position.length() - 0.004;
    const reach = Math.sqrt(
      Math.max(0, span ** 2 - (point.x - hip.x) ** 2 - (point.z - hip.z) ** 2),
    );
    height = Math.min(height, point.y + reach - hip.y + hips.position.y);
    return { thigh, shin, foot, point, yaw, pitch, speed, sign };
  });
  if (scoop === undefined && !steps.infield) {
    const entry = smoothstep(phase, 0, 1.5);
    height = lerp(0.841, height, entry);
  }
  model.position.y = scale.y * (height - hips.position.y);
  const spread = steps.infield ? infieldScoop.spread * smoothstep(scoop ?? 0, 0.08, 0.58) : 0;
  for (const { thigh, shin, foot, point, yaw, pitch, speed, sign } of legs) {
    const pole = new Vector3(sign * (0.36 - 0.22 * speed + spread), 0.5, 0.9);
    solveLimb(
      thigh,
      shin,
      foot,
      group.localToWorld(point.multiply(scale)),
      group.localToWorld(pole),
    );
    foot.quaternion
      .copy(hips.quaternion)
      .multiply(thigh.quaternion)
      .multiply(shin.quaternion)
      .invert()
      .multiply(new Quaternion().setFromEuler(new Euler(pitch, yaw, 0, "YXZ")));
  }
}

/** Turn each knee out about the hip-to-ankle line to clear the forearms.
 * Undo the rotation at the ankle so the cleat keeps its position and tilt. */
export function openPickup(bones: ReadonlyMap<string, Bone>, weight: number) {
  for (const side of ["left", "right"] as const) {
    const thigh = bones.get(side + "Thigh")!;
    const shin = bones.get(side + "Shin")!;
    const foot = bones.get(side + "Foot")!;
    const sole = thigh.quaternion.clone().multiply(shin.quaternion).multiply(foot.quaternion);
    const axis = foot.position
      .clone()
      .applyQuaternion(shin.quaternion)
      .add(shin.position)
      .normalize();
    const angle = (side === "left" ? -1 : 1) * 0.39 * weight;
    thigh.quaternion.multiply(new Quaternion().setFromAxisAngle(axis, angle));
    foot.quaternion.copy(thigh.quaternion).multiply(shin.quaternion).invert().multiply(sole);
  }
}
