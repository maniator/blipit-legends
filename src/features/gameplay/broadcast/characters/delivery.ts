import { type Bone, type Object3D, Quaternion, Vector3 } from "three";

import { STRIDE_PLANT } from "../model/battery";
import { MOUND, moundHeight } from "../model/field";
import { capture, easeBetween, LANDING, READY } from "../model/pitchMotion";
import { soleHeight, soleProfile } from "./gait";
import { solveLimb } from "./grip";

export type PitchLanding = Record<"left" | "right", { x: number; z: number; heading: number }>;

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
  const [toeDepth, toeLength] = soleProfile[soleProfile.length - 1];
  // The same absolute stride would force the shorter chains into a
  // locked knee before touchdown. Keep the plant on the same slope.
  const shorten = Math.max(0, 1.03 - model.scale.z) * 0.68;
  const plant = MOUND[2] - STRIDE_PLANT[2] - shorten;
  const legs = [true, false].map((lead) => {
    const side = leftHanded === lead ? "right" : "left";
    const thigh = bones.get(side + "Thigh")!,
      shin = bones.get(side + "Shin")!,
      foot = bones.get(side + "Foot")!;
    const rest = group.worldToLocal(foot.getWorldPosition(new Vector3()));
    return { lead, thigh, shin, foot, rest, target: new Vector3(), toe: 0 };
  });
  const front = { offset: 0.06, advance: plant, yaw: 0.09 };
  const rear = { offset: -0.111, advance: 1.18, yaw: -0.14 };
  // The first running stride pushes off the same two cleat prints
  // that ended the pitch. These coordinates are relative to the rubber.
  function landing(side: "left" | "right") {
    const lead = (side === "left") !== leftHanded;
    const { rest } = legs[lead ? 0 : 1];
    const print = lead ? front : rear;
    return {
      x: MOUND[0] - rest.x - sign * print.offset,
      z: MOUND[2] - print.advance,
      heading: Math.PI + sign * print.yaw,
    };
  }
  function drive(progress: number, stretch: boolean) {
    if (progress >= 1) return;
    const motion = capture(progress);
    const lift = stretch ? motion.stretch : motion.windup;
    const kick = lift * easeBetween(progress, 0, 0.12) * (1 - easeBetween(progress, 0.39, 0.505));
    const stride = easeBetween(progress, 0.27, 0.51);
    // Keep the rolled toe low through release. The heel crests before the
    // leg swings widest, leaving the knee bent as the hip turns over it.
    const sweep = easeBetween(progress, 0.56, 0.711) * (1 - easeBetween(progress, 0.711, LANDING));
    const around =
      easeBetween(progress, 0.572, 0.738) * (1 - easeBetween(progress, 0.738, LANDING));
    const land = easeBetween(progress, 0.643, LANDING);
    // Back up with three alternating steps. The middle footprint supports
    // the pitcher while the pivot foot returns to the rubber.
    const first = easeBetween(progress, READY, 0.886);
    const second = easeBetween(progress, 0.89, 0.944);
    const third = easeBetween(progress, 0.948, 0.997);
    const recover = easeBetween(progress, READY, 1);
    const drive = easeBetween(progress, 0.34, 0.535);
    const forward = easeBetween(progress, 0.502, 0.672);
    const finish = 1 - easeBetween(progress, 0.702, 0.848);
    const weight = easeBetween(progress, 0, 0.14) * (1 - recover);
    const height = model.scale.y;
    // Keep the head level through the gather while the pelvis turns before
    // the shoulder line. Compensate the chest separately through the finish.
    const ready = drive * (1 - finish) * (1 - recover);
    const tilt = (0.069 * drive + 0.53 * forward) * finish + 0.17 * ready;
    const chest = bones.get("upperChest")!;
    hips.rotation.set(tilt, sign * motion.pelvis * finish, -sign * 0.07 * drive * finish);
    const spine = bones.get("spine")!;
    spine.rotation.x = 0.31 * forward * finish + 0.1 * ready;
    chest.rotation.set(
      (0.065 * drive + 0.185 * forward) * finish + 0.07 * ready,
      sign * (motion.shoulders - motion.pelvis) * finish,
      -sign * 0.105 * drive * finish,
    );
    bones
      .get("neck")!
      .rotation.set(
        -0.83 * (tilt + chest.rotation.x + spine.rotation.x) + 0.055 * weight,
        -sign * motion.shoulders * finish,
        sign * 0.125 * drive * finish,
      );
    const balance =
      0.045 * weight +
      0.16 * drive * (1 - easeBetween(progress, 0.537, 0.666)) +
      0.055 * ready -
      0.025 * Math.sin((first + second + third) * Math.PI) ** 2;
    model.position.y = -balance * height;
    model.position.x =
      sign *
      (-0.095 * kick +
        0.107 * easeBetween(progress, 0.58, 0.71) * (1 - land) -
        0.077 * Math.sin((first + second + third) * Math.PI));
    const start = group.worldToLocal(pivot.fromArray(MOUND)).z;
    const trailing = easeBetween(progress, 0.402, 0.547) * (1 - land);
    const pivotYaw = sign * (-0.77 + (0.77 + rear.yaw) * land) * weight;
    for (const leg of legs) {
      const { lead, thigh, shin, foot, rest, target } = leg;
      // The group faces the plate (+Z locally). The back toe trails the
      // drive, rotates off the rubber, then swings under the pivoting hip.
      let toe: number, rise: number, advance: number;
      if (lead) {
        // Let the stride knee lead the ankle downhill. The foot stays
        // tucked through the drive and extends into a bent-knee plant.
        const tuck = easeBetween(progress, 0.328, 0.438) * (1 - easeBetween(progress, 0.438, 0.51));
        const swing = Math.sin(first * Math.PI) + Math.sin(third * Math.PI);
        advance =
          rest.z +
          (front.advance - rest.z) * (stride - first) +
          (0.62 - rest.z) * (first - third) +
          0.31 * kick -
          0.029 * tuck;
        target.x = rest.x + sign * (-0.165 * kick + front.offset * (stride - first));
        rise = 0.404 * kick + 0.097 * swing + 0.091 * tuck;
        toe = 0.39 * kick - 0.105 * swing;
      } else {
        const push = easeBetween(progress, 0.508, 0.635);
        const swing = Math.sin(second * Math.PI);
        // Draw the foot under shorter builds before opening the leg out.
        advance =
          rest.z +
          (0.5 + shorten - rest.z) * (push - land) +
          (rear.advance - rest.z) * (land - second);
        target.x = rest.x - sign * (0.38 * model.scale.x * around - rear.offset * (land - second));
        rise = 0.695 * sweep + 0.115 * swing;
        toe = 1.045 * trailing - 0.094 * swing;
        // Turn and lift the heel around the actual front studs. Undo
        // their rotated horizontal offset until the lead leg takes over.
        const forward = toeLength * Math.cos(toe) - toeDepth * Math.sin(toe);
        advance += model.scale.z * (toeLength - Math.cos(pivotYaw) * forward) * (1 - push);
        target.x -= model.scale.x * Math.sin(pivotYaw) * forward * (1 - push);
      }
      target.z = start + advance;
      const ankle = group.localToWorld(pivot.set(target.x, 0, target.z));
      const elevation = moundHeight(ankle.x, ankle.z) - group.position.y;
      const support = soleHeight(Math.cos(toe), Math.sin(toe));
      target.y = elevation + height * (0.085 + (support - 0.085) * weight + rise);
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
      pole.set(
        lead ? sign * (0.33 - 0.91 * kick) : -sign * 0.42,
        lead ? 0.6 + 0.73 * kick : 0.52 - 0.72 * sweep,
        1.03,
      );
      solveLimb(thigh, shin, foot, group.localToWorld(target), group.localToWorld(pole));
      rotation.copy(hips.quaternion).multiply(thigh.quaternion).multiply(shin.quaternion).invert();
      foot.quaternion
        .copy(rotation)
        .multiply(rotation.setFromAxisAngle(across, lead ? sign * front.yaw * weight : pivotYaw))
        .multiply(rotation.setFromAxisAngle(pitch, toe));
    }
  }
  return { drive, landing: { left: landing("left"), right: landing("right") } };
}
