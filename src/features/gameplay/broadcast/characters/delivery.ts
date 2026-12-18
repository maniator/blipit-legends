import { type Bone, type Object3D, Quaternion, Vector3 } from "three";

import { STRIDE_PLANT } from "../model/battery";
import { MOUND } from "../model/field";
import { capture, easeBetween } from "../model/pitchMotion";
import { solveLimb } from "./grip";

/** Retarget the measured pelvic lead and knee lift with two hard cleat
 * targets. All positions are resampled for each seek, including reverse replay. */
export function pitchRig(
  group: Object3D,
  model: Object3D,
  bones: ReadonlyMap<string, Bone>,
  leftHanded: boolean,
) {
  const sign = leftHanded ? -1 : 1;
  const hips = bones.get("hips")!;
  if (!hips || !bones.has("leftFoot") || !bones.has("rightFoot")) return;
  const pole = new Vector3(),
    pivot = new Vector3();
  const across = new Vector3(0, 1, 0),
    pitch = new Vector3(1, 0, 0);
  const rotation = new Quaternion();
  const legs = [true, false].map((lead) => {
    const side = leftHanded === lead ? "right" : "left";
    const thigh = bones.get(side + "Thigh")!,
      shin = bones.get(side + "Shin")!,
      foot = bones.get(side + "Foot")!;
    const rest = group.worldToLocal(foot.getWorldPosition(new Vector3()));
    return { lead, thigh, shin, foot, rest, target: new Vector3(), toe: 0 };
  });
  return function drive(progress: number, stretch: boolean) {
    if (progress >= 1) return;
    const motion = capture(progress);
    const lift = stretch ? motion.stretch : motion.windup;
    const kick = lift * easeBetween(progress, 0, 0.12) * (1 - easeBetween(progress, 0.39, 0.505));
    const stride = easeBetween(progress, 0.29, 0.515);
    const land = easeBetween(progress, 0.8, 0.91);
    const recover = easeBetween(progress, 0.89, 1);
    const drive = easeBetween(progress, 0.34, 0.535);
    const forward = easeBetween(progress, 0.49, 0.705);
    const finish = 1 - easeBetween(progress, 0.765, 0.924);
    const weight = easeBetween(progress, 0, 0.14) * (1 - recover);
    const height = model.scale.y;
    // Keep the head level through the gather while the pelvis turns before
    // the shoulder line. Compensate the chest separately through the finish.
    const tilt = (0.055 * drive + 0.245 * forward) * finish;
    const chest = bones.get("upperChest")!;
    hips.rotation.set(tilt, sign * motion.pelvis * finish, -sign * 0.07 * drive * finish);
    chest.rotation.set(
      (0.105 * drive + 0.385 * forward) * finish,
      sign * (motion.shoulders - motion.pelvis) * finish,
      -sign * 0.105 * drive * finish,
    );
    bones
      .get("neck")!
      .rotation.set(
        -tilt - chest.rotation.x + 0.08 * weight,
        -sign * motion.shoulders * finish,
        sign * 0.125 * drive * finish,
      );
    const balance =
      0.06 * weight +
      0.15 * drive * (1 - easeBetween(progress, 0.56, 0.74)) +
      0.105 * land * (1 - recover);
    model.position.y = -balance * height;
    const start = group.worldToLocal(pivot.fromArray(MOUND)).z;
    const trailing = easeBetween(progress, 0.43, 0.71) * (1 - land);
    for (const leg of legs) {
      const { lead, thigh, shin, foot, rest, target } = leg;
      // The group faces the plate (+Z locally). The back toe trails the
      // drive, rotates off the rubber, then swings under the pivoting hip.
      const ground = 0.085 * height;
      let toe: number;
      if (lead) {
        const move = stride * (1 - recover);
        const swing = Math.sin(recover * Math.PI);
        target.set(
          rest.x + sign * (-0.13 * kick + 0.06 * move),
          ground + (STRIDE_PLANT[1] - MOUND[1]) * move + height * (0.61 * kick + 0.135 * swing),
          start + rest.z + (MOUND[2] - STRIDE_PLANT[2] - rest.z) * move + 0.12 * kick,
        );
        toe = 0.46 * kick;
      } else {
        const pivotStep = easeBetween(progress, 0.445, 0.66) * (1 - land);
        target.set(
          rest.x - sign * 0.26 * trailing,
          ground + height * (0.44 * trailing + 0.11 * Math.sin(land * Math.PI)),
          start + rest.z + 0.68 * pivotStep,
        );
        toe = 1.12 * trailing;
      }
      leg.toe = toe;
      // Drop only as far as necessary to avoid stretching either chain.
      group.worldToLocal(thigh.getWorldPosition(pivot));
      const lateral = (target.x - pivot.x) / model.scale.x,
        forwardDistance = (target.z - pivot.z) / model.scale.z;
      const reach = shin.position.length() + foot.position.length() - 0.002;
      const vertical =
        Math.sqrt(Math.max(0, reach ** 2 - lateral ** 2 - forwardDistance ** 2)) * height;
      if (pivot.y - target.y > vertical) model.position.y -= pivot.y - target.y - vertical;
    }
    for (const { lead, thigh, shin, foot, target, toe } of legs) {
      pole.set(lead ? sign * (0.33 - 0.57 * kick) : -sign * 0.56, 0.52, 1.03);
      solveLimb(thigh, shin, foot, group.localToWorld(target), group.localToWorld(pole));
      rotation.copy(hips.quaternion).multiply(thigh.quaternion).multiply(shin.quaternion).invert();
      foot.quaternion
        .copy(rotation)
        .multiply(rotation.setFromAxisAngle(across, sign * (lead ? 0.09 : -0.77) * weight))
        .multiply(rotation.setFromAxisAngle(pitch, toe));
    }
  };
}
