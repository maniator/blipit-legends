import { Bone, Object3D, Quaternion, Vector3 } from "three";

import { CONTACT, waypoint } from "../model/battery";
import type { Vec3 } from "../model/types";
import { gripHandle } from "./grip";
import type { AnimationName } from "./types";

interface SwingPose {
  bones: ReadonlyMap<string, Bone>;
  animation: AnimationName;
  progress: number;
  leftHanded: boolean;
}

/** Hands start over the rear shoulder. The barrel trails the hands, crosses
 * the plate on the typed contact frame, then wraps around the lead shoulder.
 * All targets are in the hitter's stance frame, mirrored for lefties. */
export function poseBat(actor: Object3D, { bones, animation, progress, leftHanded }: SwingPose) {
  const bat = actor.getObjectByName("baseballBat");
  if (!bat) return;
  bat.visible = !["run", "walk", "slide", "celebrate"].includes(animation);
  if (!bat.visible) return;
  const sign = leftHanded ? -1 : 1;
  const bunt = animation === "bunt";
  const p =
    animation === "swing" || animation === "miss" || bunt
      ? progress
      : animation === "check"
        ? 0.43 * Math.sin(progress * Math.PI)
        : 0;
  const ready: Vec3 = [-0.136, 1.43, 0.31];
  const upright: Vec3 = [-0.27, 0.895, -0.36];
  // A miss drops the barrel below the ball while the hands stay up.
  const aim: Vec3 = bunt
    ? [0, -0.16, 0.987]
    : animation === "miss"
      ? [0.065, -0.58, 0.812]
      : [0.065, -0.32, 0.945];
  const impact = new Vector3(...CONTACT);
  // Use the fixed plate reference in the hitter's stance frame. The ball
  // touches the leading edge, one ball plus one barrel radius from the axis.
  impact.z -= 0.069;
  actor.worldToLocal(impact);
  impact.x *= sign;
  if (animation === "miss") impact.y -= 0.145;
  const knob = impact.addScaledVector(new Vector3(...aim).normalize(), -0.625).toArray();
  // Recover in front of the chest before returning to the rear shoulder.
  // On a bunt the bat pulls back directly, without a wraparound finish.
  const handle = waypoint(p, [
    [0, ready],
    [0.3, bunt ? knob : [-0.145, 1.395, 0.335]],
    [0.45, bunt ? knob : [0.052, 1.35, 0.36]],
    [0.54, knob],
    [0.7, bunt ? knob : [0.252, 1.335, 0.241]],
    [0.81, bunt ? [-0.04, 1.36, 0.353] : [0.275, 1.53, 0.159]],
    [0.935, bunt ? ready : [0.045, 1.49, 0.387]],
    [1, ready],
  ]);
  const axis = waypoint(p, [
    [0, upright],
    [0.3, bunt ? aim : [-0.46, 0.76, -0.37]],
    [0.44, bunt ? aim : [-0.93, 0.105, 0.12]],
    [0.54, aim],
    [0.666, bunt ? aim : [0.94, 0.12, 0.29]],
    [0.8, bunt ? [-0.23, 0.65, 0.45] : [0.6, 0.56, -0.65]],
    [0.91, bunt ? upright : [0.16, 0.91, 0.22]],
    [1, upright],
  ]);
  const direction = new Vector3(sign * axis[0], axis[1], axis[2]).normalize();
  const grip = new Vector3(sign * handle[0], handle[1], handle[2]);
  bat.position.copy(grip).addScaledVector(direction, -0.055);
  bat.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), direction);
  const facing = actor.getWorldQuaternion(new Quaternion());
  direction.applyQuaternion(facing);
  actor.localToWorld(grip);
  const chest = bones.get("upperChest")!;
  // The trailing hand is above the lead hand. For bunts it slides up the bat.
  for (const side of ["left", "right"] as const) {
    const lead = leftHanded ? side === "right" : side === "left";
    const across = side === "left" ? 1 : -1;
    const distance = lead ? 0 : bunt ? 0.085 + 0.093 * Math.sin(p * Math.PI) : 0.085;
    const target = grip.clone().addScaledVector(direction, distance);
    // Keep the bend plane relative to the turning ribcage. Project the
    // forearm approach onto the plane across the handle for the wrist roll.
    const pole = chest.localToWorld(
      new Vector3(across * (lead ? 0.31 : 0.385), lead ? -0.16 : -0.24, lead ? 0.47 : 0.39),
    );
    const approach = chest.localToWorld(
      new Vector3(across * (lead ? 0.315 : 0.265), lead ? -0.19 : -0.105, lead ? 0.29 : 0.345),
    );
    const outward = direction.clone().cross(target.clone().sub(approach)).multiplyScalar(across);
    gripHandle(bones, side, target, direction, outward, pole);
  }
}
