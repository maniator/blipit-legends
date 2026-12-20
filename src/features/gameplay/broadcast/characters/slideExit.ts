import { type Bone, MathUtils, type Object3D, Quaternion, Vector3 } from "three";

import { BASES, headingTo } from "../model/field";
import { setFingerGrip } from "./grip";
import { leadMarks, plantLead } from "./runnerLead";
import { joinPlant, type Reach, unwindShin } from "./slideEntry";

const up = new Vector3(0, 1, 0);
const { smoothstep, lerp } = MathUtils;

/** Rotate an ankle around a fixed point on the loaded sole. Solve
 * offset - rotatedOffset = end - start for the full turn on the left.
 * A right-foot entry just has to leave space for the second plant. */
function pivot(current: Vector3, target: Vector3, yaw: number, turn: number, left: boolean) {
  const { x, z } = target.clone().sub(current);
  const cot = 1 / Math.tan(yaw / 2);
  const stud = left
    ? new Vector3((x + z * cot) / 2, 0, (z - x * cot) / 2)
    : new Vector3(0.045, 0, 0.12);
  current.add(stud).sub(stud.applyAxisAngle(up, yaw * turn));
}

/** Pivot on the loaded cleat and bring the other foot around it. A
 * right-foot slide needs a second step after the left sole takes over. */
export function turnOnBag(
  group: Object3D,
  model: Object3D,
  bones: ReadonlyMap<string, Bone>,
  { base, progress: t }: NonNullable<Reach["settle"]>,
  mirror: boolean,
  dive: boolean,
) {
  const heading = headingTo(BASES[base - 1], BASES[base]);
  const undo = new Quaternion().setFromAxisAngle(up, heading - group.rotation.y);
  const turn = smoothstep(t, 0, 1);
  // Compute the step in the incoming baseline axes while the group turns.
  const marks = leadMarks(group, model, bones, base);
  marks.height = lerp(model.position.y, marks.height, turn);
  const hips = bones.get("hips")!;
  const blends = marks.legs.map(({ thigh, shin, foot, ankle, sole, pole }, i) => {
    const current = group.worldToLocal(foot.getWorldPosition(new Vector3()));
    const shoe = hips.quaternion
      .clone()
      .multiply(thigh.quaternion)
      .multiply(shin.quaternion)
      .multiply(foot.quaternion);
    const target = ankle.clone().sub(group.position).applyAxisAngle(up, -heading);
    const left = i === 0;
    // With the right foot loaded, place the left on the pad before
    // lifting the right. Otherwise step the right past the planted left.
    const step = mirror
      ? left
        ? smoothstep(t, 0, 0.54)
        : smoothstep(t, 0.54, 1)
      : left
        ? turn
        : smoothstep(t, 0.09, 0.92);
    const swivel = !mirror ? turn : left ? step : 0.8 * smoothstep(t, 0, 0.54) + 0.2 * step;
    if (left !== mirror) pivot(current, target, sole.angleTo(undo), swivel, left);
    if (left && !mirror) current.y = lerp(current.y, target.y, step);
    else current.lerp(target, step);
    const swing = Math.sin(Math.PI * step);
    if (!mirror && !left)
      current.y += 0.125 * smoothstep(t, 0, 0.17) * (1 - smoothstep(t, 0.84, 1));
    if (mirror) current.y += 0.145 * swing;
    if (!left) {
      current.x -= (mirror ? 0 : 0.22) * swing;
      current.z += (mirror ? 0.15 : 0.51) * swing;
    }
    ankle.copy(current).applyAxisAngle(up, heading).add(group.position);
    sole.slerp(shoe.premultiply(undo), 1 - swivel);
    pole.lerp(shin.getWorldPosition(new Vector3()), 1 - smoothstep(t, 0, 0.6));
    if (dive && left !== mirror && t < 0.37)
      return () => {
        const flat = unwindShin(hips, thigh, shin, foot, 1 - smoothstep(t, 0, 0.37));
        foot.quaternion.copy(flat).multiply(sole);
      };
    return joinPlant(thigh, shin, foot, smoothstep(t, 0, 0.064));
  });
  model.position.applyQuaternion(undo);
  model.position.x *= 1 - turn;
  model.position.z *= 1 - turn;
  plantLead(group, model, bones, marks);
  for (const settle of blends) settle?.();
  if (dive) {
    // Lift the palm in front of the knee, then let both arms fall
    // outside the thighs as the fingers come off the pad.
    const lift = smoothstep(t, 0, 0.2) * (1 - smoothstep(t, 0.24, 0.56));
    bones.get(mirror ? "rightUpperArm" : "leftUpperArm")!.rotation.x -= 0.6 * lift;
    const clear = smoothstep(t, 0.32, 0.52) * (1 - smoothstep(t, 0.62, 0.98));
    bones.get("leftUpperArm")!.rotation.z += 0.36 * clear;
    bones.get("rightUpperArm")!.rotation.z -= 0.36 * clear;
    const fingers = [...bones]
      .filter(([name]) => name.includes("Finger"))
      .map(([, bone]) => [bone, bone.quaternion.clone()] as const);
    setFingerGrip(bones, "runner", "lead", 0);
    for (const [bone, q] of fingers) bone.quaternion.slerp(q, 1 - turn);
  } else {
    // Tuck inside the retreating mitt before the last step.
    if (!mirror)
      bones.get("rightUpperArm")!.rotation.z +=
        0.06 * smoothstep(t, 0, 0.18) * (1 - smoothstep(t, 0.32, 0.53));
    bones.get("rightUpperArm")!.rotation.z -=
      0.07 * smoothstep(t, 0.4, 0.67) * (1 - smoothstep(t, 0.72, 1));
    bones.get("neck")!.rotation.y *= 1 - turn;
  }
}
