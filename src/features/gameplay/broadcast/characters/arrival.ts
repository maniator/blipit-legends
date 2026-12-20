import { type Bone, MathUtils, type Object3D, Quaternion, Vector3 } from "three";

import { BASES, headingTo, INFIELD_HEIGHT } from "../model/field";
import { stepDistance } from "../model/pose";
import type { HandTargets } from "../model/types";
import { leadMarks, plantLead } from "./runnerLead";

const up = new Vector3(0, 1, 0);
const { smoothstep, lerp } = MathUtils;

/** Stop on the inside shoe. Step the other one around the pad as the
 * torso turns to the mound, finishing at the next lead's exact marks. */
export function plantArrival(
  group: Object3D,
  model: Object3D,
  bones: ReadonlyMap<string, Bone>,
  { base, turn }: NonNullable<HandTargets["arrival"]>,
) {
  const bag = new Vector3(...BASES[base]);
  const d = bag.distanceTo(group.position);
  if (d >= 1.72) return;
  const load = 1 - smoothstep(d, 0, 1.72);
  const marks = leadMarks(group, model, bones, base);
  const heading = headingTo(BASES[base - 1], BASES[base]);
  const pivot = smoothstep(turn, 0, 1);
  const hips = bones.get("hips")!;
  marks.height = lerp(model.position.y, marks.height - 0.045 * (1 - pivot), load);
  for (const [index, leg] of marks.legs.entries()) {
    const { ankle, sole, thigh, shin, foot } = leg;
    const weight = 1 - smoothstep(d, index === 0 ? 0.25 : 0.36, index === 0 ? 1.14 : 1.58);
    if (index === 1) {
      // Two steps on the outside of the bag. Keep the sole fixed
      // while loaded, with clearance for the toe as the foot passes.
      const phase = Math.min(2, turn * 2);
      const step = Math.min(1, Math.floor(phase));
      const swing = MathUtils.clamp((phase - step - 0.07) / 0.86, 0, 1);
      const arc = (step + stepDistance(swing, 0.15)) / 2;
      const radius = lerp(0.49, Math.hypot(0.39, 0.13), smoothstep(arc, 0.55, 1));
      const angle = heading + lerp(-2.82, Math.atan2(0.39, 0.13), arc);
      ankle
        .set(
          radius * Math.sin(angle),
          INFIELD_HEIGHT + 0.089 * model.scale.y + 0.172 * Math.sin(Math.PI * swing),
          radius * Math.cos(angle),
        )
        .add(bag);
    }
    const original = foot.getWorldPosition(new Vector3());
    ankle.lerp(original, 1 - weight);
    ankle.y += 0.13 * Math.sin(Math.PI * weight);
    const planted = new Quaternion().setFromAxisAngle(up, heading - group.rotation.y);
    planted.slerp(sole, pivot);
    sole
      .copy(hips.quaternion)
      .multiply(thigh.quaternion)
      .multiply(shin.quaternion)
      .multiply(foot.quaternion)
      .slerp(planted, weight);
    const forward = group.localToWorld(new Vector3(0, 0.52, 1));
    leg.pole.lerp(forward, 1 - weight);
  }
  plantLead(group, model, bones, marks);
}
