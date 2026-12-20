import { Bone, MathUtils, Object3D, Quaternion, Vector3 } from "three";

import type { HandTargets } from "../model/types";
import { dropBat, unload } from "./batExit";
import { gripHandle } from "./grip";
import { batPath, type SwingPath } from "./swingPath";

interface SwingPose extends SwingPath {
  bones: ReadonlyMap<string, Bone>;
  carry?: boolean;
  duck?: number;
  exit?: HandTargets["boxExit"];
}

/** With the rear hand occupied by the bat, the lead hand catches the
 * near edge of the visor. The target moves with the nodding head bone. */
function adjustHelmet(actor: Object3D, { bones, progress, leftHanded }: SwingPose) {
  const head = bones.get("head")!;
  const side = leftHanded ? "right" : "left";
  const sign = leftHanded ? -1 : 1;
  const reach =
    MathUtils.smoothstep(progress, 0, 0.4) * (1 - MathUtils.smoothstep(progress, 0.65, 1));
  const visor = head.localToWorld(new Vector3(sign * 0.05, 0.073, 0.177));
  const target = actor.localToWorld(new Vector3(sign * 0.33, 0.91, 0.17)).lerp(visor, reach);
  const rotation = head.getWorldQuaternion(new Quaternion());
  gripHandle(
    bones,
    side,
    target,
    new Vector3(sign, 0, 0).applyQuaternion(rotation),
    new Vector3(0, 0, 1).applyQuaternion(rotation),
    actor.localToWorld(new Vector3(sign * 0.47, 1.14 + reach * 0.23, 0.24)),
  );
}

/** Keep the barrel over the outside shoulder, with the lower hand free to
 * swing. Use the same anatomical grip and mirrored finger curl as at bat. */
function shoulderBat(
  actor: Object3D,
  bat: Object3D,
  { bones, animation, progress, leftHanded }: SwingPose,
) {
  const side = leftHanded ? "left" : "right";
  const sign = leftHanded ? 1 : -1;
  const swing =
    animation === "adjust-helmet"
      ? 0
      : Math.sin(progress * (animation === "walk" ? 4 : 6) * Math.PI);
  const grip = new Vector3(sign * 0.338, 1.058 + swing * 0.038, 0.265 + swing * 0.035);
  const axis = new Vector3(sign * 0.125, 0.84, -0.55 + swing * 0.08).normalize();
  bat.position.copy(grip).addScaledVector(axis, -0.08);
  bat.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), axis);
  const facing = actor.getWorldQuaternion(new Quaternion());
  gripHandle(
    bones,
    side,
    actor.localToWorld(grip),
    axis.applyQuaternion(facing),
    new Vector3(sign, 0, -0.35).applyQuaternion(facing),
    actor.localToWorld(new Vector3(sign * 0.43, 1.06, -0.13)),
  );
}

export function poseBat(actor: Object3D, swing: SwingPose) {
  const { bones, animation, progress, leftHanded, carry } = swing;
  const bat = actor.getObjectByName("baseballBat");
  if (!bat) return;
  if (carry) {
    bat.visible = true;
    if (animation === "adjust-helmet") adjustHelmet(actor, swing);
    return shoulderBat(actor, bat, swing);
  }
  bat.visible = !["run", "walk", "slide", "celebrate"].includes(animation);
  const sign = leftHanded ? -1 : 1;
  if (!bat.visible) {
    if (swing.exit) dropBat(actor, bat, sign, swing.exit);
    return;
  }
  const { p, bunt, direction, grip } = batPath(actor, swing);
  if (swing.duck) {
    // Lower the handle with the belt, keeping both palms on the bat.
    grip.lerp(new Vector3(-sign * 0.172, 0.982, 0.412), swing.duck);
    // Sweep around the brim instead of through it when reversing the tilt.
    const around = 4 * swing.duck * (1 - swing.duck);
    direction.lerp(new Vector3(sign * 0.89, 0.156, 0.424), swing.duck);
    direction.z += 0.37 * around;
    direction.normalize();
  }
  if (swing.exit) unload(grip, direction, sign, swing.exit);
  const settling = animation === "settle";
  const grasp = settling ? MathUtils.smoothstep(progress, 0, 0.64) : 1;
  if (settling) {
    const carried = new Vector3(-sign * 0.125, 0.84, -0.55).normalize();
    const rest = new Vector3(-sign * 0.338, 1.058, 0.265).addScaledVector(carried, -0.025);
    const weight = 1 - MathUtils.smoothstep(progress, 0, 0.88);
    grip.lerp(rest, weight);
    direction.lerp(carried, weight).normalize();
  }
  bat.position.copy(grip).addScaledVector(direction, -0.055);
  bat.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), direction);
  if (swing.exit) dropBat(actor, bat, sign, swing.exit);
  const facing = actor.getWorldQuaternion(new Quaternion());
  direction.applyQuaternion(facing);
  actor.localToWorld(grip);
  const chest = bones.get("upperChest")!;
  const walk = swing.exit?.finish === "take" || swing.exit?.finish === "prepare";
  if (swing.exit && walk) {
    // Open the shoulders with the handle as a walk takes the hitter
    // out of a closed stance. Keep watching the ball over the turn.
    const turn = sign * 0.61 * MathUtils.smoothstep(swing.exit.airborne, -0.18, -0.018);
    chest.rotation.y += turn;
    bones.get("neck")!.rotation.y -= turn;
  }
  const wrap = swing.duck
    ? MathUtils.smoothstep(swing.duck, 0, 0.4)
    : swing.hitting && !bunt
      ? MathUtils.smoothstep(p, 0.31, 0.43) * (1 - MathUtils.smoothstep(p, 0.87, 0.96))
      : 0;
  // The trailing hand is above the lead hand. For bunts it slides up the bat.
  for (const side of ["left", "right"] as const) {
    const lead = leftHanded ? side === "right" : side === "left";
    const across = side === "left" ? 1 : -1;
    const distance = lead ? 0 : bunt ? 0.085 + 0.093 * Math.sin(p * Math.PI) : 0.025 + 0.06 * grasp;
    const target = grip.clone().addScaledVector(direction, distance);
    if (swing.exit && swing.exit.airborne > 0) {
      // Split the hands after letting go. The free arm swings back
      // toward its own hip as the other hand leads the first step.
      const open = MathUtils.smoothstep(swing.exit.airborne, 0, lead ? 0.3 : 0.215);
      const free = lead
        ? chest.localToWorld(new Vector3(across * 0.42, -0.29, 0.425))
        : chest.localToWorld(new Vector3(across * 0.416, -0.418, 0.377));
      target.lerp(free, open);
      // Open on opposite sides of the departing handle. Let the
      // bottom hand drop while the upper hand returns to its shoulder.
      const clear =
        MathUtils.smoothstep(swing.exit.airborne, 0, 0.087) *
        (1 - MathUtils.smoothstep(swing.exit.airborne, 0.098, 0.232));
      target.y += clear * (lead ? -0.113 : 0.171);
    }
    // Keep the bend plane relative to the turning ribcage. Project the
    // forearm approach onto the plane across the handle for the wrist roll.
    const extension =
      MathUtils.smoothstep(p, 0.38, 0.485) * (1 - MathUtils.smoothstep(p, 0.5, 0.58));
    const pole = chest.localToWorld(
      new Vector3(
        across * (lead ? 0.31 + 0.12 * extension : 0.385),
        lead ? -0.16 : -0.24,
        lead ? 0.47 + 0.1 * extension : 0.39,
      ),
    );
    const approach = chest.localToWorld(
      new Vector3(across * (lead ? 0.315 : 0.265), lead ? -0.19 : -0.105, lead ? 0.29 : 0.345),
    );
    if (swing.exit && lead && walk) {
      // With no follow-through the hands start at the back shoulder.
      // Drop the lead elbow under the grip as the knob passes the chest.
      const lower = MathUtils.smoothstep(swing.exit.airborne, -0.177, -0.058);
      const carry = actor.localToWorld(new Vector3(across * 0.34, 0.94, 0.09));
      const clear = MathUtils.smoothstep(swing.exit.airborne, 0, 0.18);
      carry.lerp(chest.localToWorld(new Vector3(across * 0.53, -0.33, 0.24)), clear);
      pole.lerp(carry, lower);
      approach.lerp(actor.localToWorld(new Vector3(across * 0.24, 1.25, -0.085)), lower);
    }
    if (swing.exit && !lead) {
      const draw =
        MathUtils.smoothstep(swing.exit.airborne, -0.15, -0.075) *
        (1 - MathUtils.smoothstep(swing.exit.airborne, -0.075, 0));
      pole.add(new Vector3(-sign * 0.06, -0.06, 0).applyQuaternion(facing).multiplyScalar(draw));
    }
    const reach = target.clone().sub(approach);
    const release =
      swing.exit && !lead ? MathUtils.smoothstep(swing.exit.airborne, -0.15, -0.028) : 0;
    if (release) {
      // As the rear hand leaves the shoulder the forearm can line up
      // with the bat. Transfer the wrist roll to the frame of the
      // handle before that alignment can reverse the palm. Keep the
      // wrist above the lower forearm as the bat rolls toward the field.
      const plane = new Vector3(0.095 * sign, 0.035, 0.095).applyQuaternion(facing);
      reach.lerp(plane, release);
    }
    const outward = direction.clone().cross(reach).multiplyScalar(across);
    if (grasp < 1) {
      // Keep the exact hand, wrist roll and elbow positions from the
      // one-handed carry. The free hand arcs in front of the jersey before
      // closing over the knob. This also works in reverse on departure.
      const local = (x: number, y: number, z: number) =>
        actor.localToWorld(new Vector3(sign * x, y, z));
      if (lead) {
        target.lerp(local(0.33, 0.91, 0.17), 1 - grasp);
        target.addScaledVector(
          new Vector3(0, 0, 1).applyQuaternion(facing),
          0.15 * Math.sin(Math.PI * grasp),
        );
        pole.lerp(local(0.47, 1.14, 0.24), 1 - grasp);
        const roll = bones.get("head")!.getWorldQuaternion(new Quaternion());
        const axis = new Vector3(sign, 0, 0)
          .applyQuaternion(roll)
          .lerp(direction, grasp)
          .normalize();
        outward.normalize().lerp(new Vector3(0, 0, 1).applyQuaternion(roll), 1 - grasp);
        gripHandle(bones, side, target, axis, outward, pole);
        continue;
      }
      pole.lerp(local(-0.43, 1.06, -0.13), 1 - grasp);
      outward.normalize().lerp(new Vector3(-sign, 0, -0.35).applyQuaternion(facing), 1 - grasp);
    }
    const opening = swing.exit ? MathUtils.smoothstep(swing.exit.airborne, 0, 0.081) : 0;
    gripHandle(bones, side, target, direction, outward, pole, wrap * (1 - release), opening);
    // Unwind the wrist along with the fingers. Keeping the grip after
    // release can fold the hand against the forearm on the first stride.
    if (opening) bones.get(side + "Hand")!.quaternion.slerp(new Quaternion(), opening);
  }
}
