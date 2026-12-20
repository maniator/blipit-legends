import { type Bone, MathUtils, type Object3D, Vector3 } from "three";

import { GATHER_POSE } from "../model/defensiveStance";
import { solveLimb } from "./grip";
import { animationPose, keyframes } from "./poses";

const { smoothstep } = MathUtils;

const gather = animationPose("field", GATHER_POSE, "fielder");
const cock = animationPose("throw", 0.32, "fielder");
export const backFoot = { width: 0.188, z: 0.06 };
export const leadFoot = { width: 0.154, z: 0.877 };

/** Keep loading the throwing side while the torso comes out of the
 * pickup. The first pose matches the exchange without passing upright. */
export function returnPose(p: number) {
  return p < 0.32
    ? keyframes(
        [
          [0, gather],
          [0.32, cock],
        ],
        p,
      )
    : animationPose("throw", p, "fielder");
}

/** Brace on the throwing side, stride onto the opposite cleat and
 * let the back leg swing through. The root and shoe offsets use the
 * same displacement so the forward foot stays planted under load. */
export function returnThrow(
  group: Object3D,
  model: Object3D,
  bones: ReadonlyMap<string, Bone>,
  mirror: boolean,
  p: number,
  step: number,
  outfield = false,
) {
  const weight = smoothstep(p, 0, 0.26) * (1 - smoothstep(p, 0.83, 1));
  const land = smoothstep(p, 0, 0.42);
  const drive = outfield ? smoothstep(p, 0.39, 0.89) : smoothstep(p, 0.36, 0.86);
  const across = smoothstep(p, 0.42, 0.68) * (1 - smoothstep(p, 0.68, 1));
  const swing = outfield ? smoothstep(p, 0.34, 0.67) * (1 - smoothstep(p, 0.67, 0.9)) : 0;
  const pivot = step === 0;
  const forward = mirror ? "right" : "left";
  const hips = bones.get("hips")!;
  const spine = bones.get("spine")!;
  model.position.y -= weight * model.scale.y * (0.085 + 0.046 * Math.sin(Math.PI * land));
  spine.rotation.x += 0.31 * across;
  if (outfield) {
    // Stride with the glove shoulder leading, then turn the belt
    // before the chest. Carry the throwing shoulder through release.
    const sign = mirror ? -1 : 1;
    const load = smoothstep(p, 0.06, 0.29);
    const recover = 1 - smoothstep(p, 0.73, 1);
    const belt = -0.58 + 1.14 * smoothstep(p, 0.25, 0.57);
    const turn = -1.02 + 1.99 * smoothstep(p, 0.35, 0.66);
    // Stay down through landing to keep the rear knee unlocked.
    model.position.y -= 0.041 * smoothstep(p, 0.27, 0.4) * (1 - smoothstep(p, 0.43, 0.56));
    spine.rotation.x += 0.05 * smoothstep(p, 0.5, 0.62) * (1 - smoothstep(p, 0.66, 0.85));
    hips.rotation.y = sign * load * recover * belt;
    bones.get("upperChest")!.rotation.y = sign * load * recover * (turn - belt);
  }
  for (const side of ["left", "right"]) {
    const lead = side === forward;
    const sign = side === "left" ? 1 : -1;
    const thigh = bones.get(side + "Thigh")!;
    const shin = bones.get(side + "Shin")!;
    const foot = bones.get(side + "Foot")!;
    const lift = lead
      ? (pivot ? 0.095 : 0.18) * Math.sin(Math.PI * land)
      : outfield
        ? 0.315 * swing
        : (pivot ? 0.112 : 0.29) * Math.sin(Math.PI * drive);
    // On a long throw the rear shoe trails the hips, then swings
    // around the outside of the planted leg as the torso recovers.
    const trail = backFoot.z + 1.09 * drive - 0.235 * swing * smoothstep(p, 0.43, 0.59);
    const reach = pivot
      ? lead
        ? 0.293 * land
        : -0.19 + 0.29 * drive
      : (lead ? leadFoot.z * land : trail) - step;
    const target = new Vector3(
      sign * (lead ? leadFoot.width : backFoot.width + 0.17 * swing),
      0.086 * model.scale.y + lift,
      reach,
    );
    const point = foot.getWorldPosition(new Vector3()).lerp(group.localToWorld(target), weight);
    const pole = group.localToWorld(new Vector3(sign * 0.35, 0.48, 0.85));
    solveLimb(thigh, shin, foot, point, pole);
    const flat = hips.quaternion
      .clone()
      .multiply(thigh.quaternion)
      .multiply(shin.quaternion)
      .invert();
    // The return starts with square soles. The new knee pole must not
    // roll the shoe and push the hips up at the instant of the exchange.
    if (outfield) foot.quaternion.copy(flat);
    else foot.quaternion.slerp(flat, weight);
    foot.rotation.x += (lead ? -0.45 : 1.72) * lift;
  }
}
