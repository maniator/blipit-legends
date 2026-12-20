import { type Bone, MathUtils, type Object3D, Quaternion, Vector3 } from "three";

import { BAG_TOP, BASES, headingTo, INFIELD_HEIGHT } from "../model/field";
import type { HandTargets } from "../model/types";
import { solveLimb } from "./grip";

const { smoothstep, lerp } = MathUtils;
const up = new Vector3(0, 1, 0);

function shuffle(phase: number, count: number, length: number, left: boolean) {
  // The foot nearest the next bag opens first. The trail foot
  // gathers under the hips without crossing the lead leg.
  const hop = Math.min(count - 1, Math.floor(phase));
  const liftOff = left ? 0.34 : 0.04;
  const landing = left ? 1 : 0.71;
  const swing = MathUtils.clamp((phase - hop - liftOff) / (landing - liftOff), 0, 1);
  const travel = smoothstep(swing, 0, 1);
  const mark = (step: number) => {
    if (!step) return left ? 0.01 : 0.39;
    return (length * step) / count + (left ? -1 : 1) * (step === count ? 0.24 : 0.13);
  };
  const pad =
    left && hop === 0 ? (BAG_TOP - INFIELD_HEIGHT) * (1 - smoothstep(travel, 0.53, 0.95)) : 0;
  return {
    z: lerp(mark(hop), mark(hop + 1), travel),
    lift: pad + 0.058 * Math.sin(Math.PI * swing),
  };
}

/** Short shuffles off the pad. The marks are fixed on the baseline,
 * even as the runner watches the mound and turns to break. */
export function leadFootwork(
  group: Object3D,
  model: Object3D,
  bones: ReadonlyMap<string, Bone>,
  { base, length, drive }: NonNullable<HandTargets["leadStep"]>,
) {
  model.position.y += INFIELD_HEIGHT;
  if (drive >= 1.56) return;
  const bag = new Vector3(...BASES[base]);
  const count = length < 2 ? 2 : 3;
  const phase =
    length === 0
      ? 0
      : count * MathUtils.clamp((group.position.distanceTo(bag) - drive) / length, 0, 1);
  const stride = smoothstep(drive, 0, 1.56);
  const shift = Math.sin(phase * 2 * Math.PI) * (1 - stride);
  const lean = Math.sin(phase * Math.PI) * (1 - stride);
  bones.get("upperChest")!.rotation.z += 0.08 * shift;
  bones.get("neck")!.rotation.z -= 0.08 * shift;
  for (const side of ["left", "right"]) {
    const sign = side === "left" ? 1 : -1;
    bones.get(side + "UpperArm")!.rotation.x += sign * 0.26 * lean;
    bones.get(side + "Forearm")!.rotation.x -= 0.16 * Math.abs(lean);
  }
  const marks = leadMarks(group, model, bones, base, { phase, count, length, stride, drive });
  plantLead(group, model, bones, marks);
}

/** Start with the same two marks for a waiting runner or the last step
 * out of a safe slide. Shuffles move the marks along the next baseline. */
export function leadMarks(
  group: Object3D,
  model: Object3D,
  bones: ReadonlyMap<string, Bone>,
  base: number,
  { phase, count, length, stride, drive } = { phase: 0, count: 2, length: 0, stride: 0, drive: 0 },
) {
  const bag = new Vector3(...BASES[base]);
  const heading = headingTo(BASES[base], BASES[base + 1]);
  const hips = bones.get("hips")!;
  const scale = model.scale;
  const height = lerp(
    (0.865 - (0.06 * phase) / count + 0.029 * Math.sin(Math.PI * phase) ** 2 - hips.position.y) *
      scale.y +
      INFIELD_HEIGHT,
    model.position.y,
    stride,
  );
  const legs = ["left", "right"].map((side, index) => {
    const thigh = bones.get(side + "Thigh")!,
      shin = bones.get(side + "Shin")!,
      foot = bones.get(side + "Foot")!;
    const sign = index === 0 ? 1 : -1;
    const { z, lift } = shuffle(phase, count, length, index === 0);
    const blend =
      index === 0
        ? length === 0
          ? smoothstep(drive, 0.28, 0.8)
          : smoothstep(drive, 0, 0.77)
        : smoothstep(drive, 0.46, 1.56);
    const ankle = new Vector3(sign * 0.13, INFIELD_HEIGHT + 0.089 * scale.y + lift, z)
      .applyAxisAngle(up, heading)
      .add(bag);
    ankle.lerp(foot.getWorldPosition(new Vector3()), blend);
    ankle.y += 0.115 * Math.sin(Math.PI * blend);
    const sole = new Quaternion().setFromAxisAngle(
      up,
      heading - group.rotation.y + 0.48 + sign * 0.12,
    );
    sole.slerp(
      hips.quaternion
        .clone()
        .multiply(thigh.quaternion)
        .multiply(shin.quaternion)
        .multiply(foot.quaternion),
      blend,
    );
    const pole = group.localToWorld(new Vector3(sign * 0.38 * (1 - stride), 0.52, 1));
    // Hand the bend back to the animated knee during push-off. Matching
    // the ankle alone leaves a visible snap when the shuffle solve ends.
    if (drive > 1.05)
      pole.lerp(shin.getWorldPosition(new Vector3()), smoothstep(drive, 1.05, 1.56));
    return { thigh, shin, foot, ankle, sole, pole };
  });
  return { height, legs };
}

export function plantLead(
  group: Object3D,
  model: Object3D,
  bones: ReadonlyMap<string, Bone>,
  { height, legs }: ReturnType<typeof leadMarks>,
) {
  const hips = bones.get("hips")!;
  const scale = model.scale;
  for (const { thigh, shin, foot, ankle } of legs) {
    // Stay within the reach of the shorter loaded leg on every build.
    const target = group.worldToLocal(ankle.clone());
    target.x -= model.position.x;
    target.z -= model.position.z;
    target.divide(scale);
    const hip = thigh.position.clone().applyQuaternion(hips.quaternion).add(hips.position);
    const span = shin.position.length() + foot.position.length() - 0.003;
    const reach = Math.sqrt(
      Math.max(0, span ** 2 - (target.x - hip.x) ** 2 - (target.z - hip.z) ** 2),
    );
    height = Math.min(height, (target.y + reach - hip.y) * scale.y);
  }
  model.position.y = height;
  for (const { thigh, shin, foot, ankle, sole, pole } of legs) {
    solveLimb(thigh, shin, foot, ankle, pole);
    foot.quaternion
      .copy(hips.quaternion)
      .multiply(thigh.quaternion)
      .multiply(shin.quaternion)
      .invert()
      .multiply(sole);
  }
}
