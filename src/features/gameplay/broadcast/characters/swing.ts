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
  const ready: Vec3 = [-0.136, 1.43, 0.236];
  const upright: Vec3 = [-0.27, 0.895, -0.36];
  const aim: Vec3 = bunt ? [0, -0.16, 0.987] : [0.065, -0.32, 0.945];
  const impact = new Vector3(...CONTACT);
  // Use the fixed plate reference in the hitter's stance frame. The ball
  // touches the leading edge, one ball plus one barrel radius from the axis.
  impact.z -= 0.069;
  actor.worldToLocal(impact);
  impact.x *= sign;
  if (animation === "miss") impact.y -= 0.29;
  const knob = impact.addScaledVector(new Vector3(...aim).normalize(), -0.625).toArray();
  const handle = waypoint(p, [
    [0, ready],
    [0.3, bunt ? knob : [-0.165, 1.395, 0.23]],
    [0.45, bunt ? knob : [0.052, 1.29, 0.32]],
    [0.54, knob],
    [0.7, bunt ? knob : [0.308, 1.315, 0.23]],
    [0.81, [0.245, 1.53, 0.095]],
    [1, ready],
  ]);
  const axis = waypoint(p, [
    [0, upright],
    [0.3, bunt ? aim : [-0.46, 0.76, -0.37]],
    [0.44, bunt ? aim : [-0.93, 0.105, 0.12]],
    [0.54, aim],
    [0.666, bunt ? aim : [0.94, 0.22, 0.17]],
    [0.8, [0.6, 0.56, -0.65]],
    [1, upright],
  ]);
  const direction = new Vector3(sign * axis[0], axis[1], axis[2]).normalize();
  const grip = new Vector3(sign * handle[0], handle[1], handle[2]);
  bat.position.copy(grip).addScaledVector(direction, -0.055);
  bat.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), direction);
  const facing = actor.getWorldQuaternion(new Quaternion());
  direction.applyQuaternion(facing);
  actor.localToWorld(grip);
  // The trailing hand is above the lead hand. For bunts it slides up the bat.
  for (const side of ["left", "right"] as const) {
    const lead = leftHanded ? side === "right" : side === "left";
    const across = side === "left" ? 1 : -1;
    const distance = lead ? 0 : bunt ? 0.085 + 0.093 * Math.sin(p * Math.PI) : 0.085;
    const target = grip.clone().addScaledVector(direction, distance);
    const outward = new Vector3(across, lead ? -0.6 : 0.6, -0.55).applyQuaternion(facing);
    const pole = actor.localToWorld(new Vector3(across * 0.55, lead ? 1.01 : 1.26, -0.01));
    gripHandle(bones, side, target, direction, outward, pole);
  }
}
