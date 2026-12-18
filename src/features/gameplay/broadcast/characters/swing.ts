import { Bone, MathUtils, Object3D, Quaternion, Vector3 } from "three";

import { CONTACT, waypoint } from "../model/battery";
import type { HandTargets, Vec3 } from "../model/types";
import { dropBat, unload } from "./batExit";
import { gripHandle } from "./grip";
import type { Stance } from "./hitter";
import type { AnimationName } from "./types";

interface SwingPose {
  bones: ReadonlyMap<string, Bone>;
  animation: AnimationName;
  progress: number;
  leftHanded: boolean;
  carry?: boolean;
  hitting?: HandTargets["hitting"];
  barrel?: HandTargets["barrel"];
  exit?: HandTargets["boxExit"];
  stance: Stance;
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

/** Interpolate angle through the zone. A square collision transfers some
 * of the barrel's momentum to the ball, while a miss or graze carries
 * the incoming speed straight through into the finish. */
function throughZone(
  p: number,
  from: Vec3,
  aim: Vec3,
  to: Vec3,
  effort: number,
  surface: SwingPose["barrel"],
): Vec3 {
  const before = p < 0.54;
  const span = before ? 0.1 : 0.126;
  const t = before ? (p - 0.44) / span : (p - 0.54) / span;
  const bearing = (v: Vec3) => Math.atan2(v[0], v[2]);
  const advance = MathUtils.smoothstep(t, 0, 1);
  const start = before ? from : aim;
  const end = before ? aim : to;
  const retained = before || !surface || surface === "glance" ? 1 : 0.85;
  const speed = (29.6 + 1.7 * effort) * span * retained;
  const tangent = before ? t * t * (t - 1) : t * (1 - t) ** 2;
  const angle = MathUtils.lerp(bearing(start), bearing(end), advance) + speed * tangent;
  const slope = (v: Vec3) => v[1] / Math.hypot(v[0], v[2]);
  return [Math.sin(angle), MathUtils.lerp(slope(start), slope(end), advance), Math.cos(angle)];
}

// Approximate the surface normal in the plane across the barrel. Backward
// deflections graze the top, while a grounder comes off the lower half.
const impactTilt = { ground: -0.35, line: 0.21, fly: 0.65, deep: 0.5, pop: 1.19, glance: 1.54 };

/** Hands start over the rear shoulder. The barrel trails the hands, crosses
 * the plate on the typed contact frame, then wraps around the lead shoulder.
 * All targets are in the hitter's stance frame, mirrored for lefties. */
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
  const bunt = animation === "bunt";
  const p =
    animation === "swing" || animation === "practice" || animation === "miss" || bunt
      ? progress
      : animation === "check"
        ? 0.43 * Math.sin(progress * Math.PI)
        : 0;
  // Waggle from the wrists before the pitch. Both hands still solve
  // against the same moving handle and return to the real swing grip.
  const waggle =
    animation === "idle" ? Math.sin(4 * Math.PI * progress) * Math.sin(progress * Math.PI) ** 2 : 0;
  const { high, tilt } = swing.stance;
  const ready: Vec3 = [-0.136 + 0.25 * tilt, 1.43 + high + 0.035 * waggle, 0.31 + 0.027 * waggle];
  const upright: Vec3 = [-0.27 + tilt + 0.16 * waggle, 0.895, -0.36 - 0.12 * waggle];
  // Swing over a low pitch and under a high one. Dropping an already
  // low barrel farther would pull the lead hand past the knob.
  const location = swing.hitting?.location ?? CONTACT;
  const drop = CONTACT[1] - location[1];
  const over = drop > 0.105;
  const inside = location[0] * sign;
  const aim: Vec3 = bunt
    ? [0, -0.16 - 0.42 * drop, 0.987]
    : animation === "miss"
      ? [0.065, over ? -0.32 : -0.58, 0.812]
      : [0.065 + inside * 0.47, -0.32 - 0.88 * drop, 0.945];
  // A dry swing stays in the on-deck circle. Only real contact uses
  // the world-space plate point and the two radii at the barrel.
  const impact = new Vector3(0.19, CONTACT[1], 0.87);
  if (animation !== "practice") {
    impact.fromArray(location);
    actor.worldToLocal(impact);
    impact.x *= sign;
    if (swing.barrel) {
      const tilt = impactTilt[swing.barrel];
      const forward = new Vector3(aim[2], 0, -aim[0]).normalize();
      const up = new Vector3(...aim).cross(forward).normalize();
      impact.addScaledVector(forward, -0.069 * Math.cos(tilt));
      impact.addScaledVector(up, -0.069 * Math.sin(tilt));
    } else impact.x -= 0.069;
  }
  if (animation === "miss") impact.y += over ? 0.145 : -0.145;
  const knob = impact.addScaledVector(new Vector3(...aim).normalize(), -0.625).toArray();
  const effort =
    swing.hitting?.approach === "protect" ? -1 : swing.hitting?.approach === "drive" ? 1 : 0;
  // Recover in front of the chest before returning to the rear shoulder.
  // On a bunt the bat pulls back directly, without a wraparound finish.
  const handle = waypoint(p, [
    [0, ready],
    [0.3, bunt ? knob : [-0.199 - 0.035 * effort, 1.395 + high * 0.5, 0.335]],
    [0.45, bunt ? knob : swing.hitting ? [0.085, 1.3, 0.45] : [0.07, 1.35, 0.41]],
    [0.54, knob],
    [0.7, bunt ? knob : [0.322, 1.335 + 0.081 * effort, 0.258]],
    [0.81, bunt ? [-0.04, 1.36, 0.353] : [0.275, 1.53, 0.159]],
    [0.935, bunt ? ready : [0.045, 1.49, 0.387]],
    [1, ready],
  ]);
  const trail: Vec3 = [-0.93, 0.105, 0.12];
  const exit: Vec3 = [0.94, 0.12 + 0.14 * effort, 0.29 - 0.16 * effort];
  const axis =
    !bunt && p >= 0.44 && p <= 0.666
      ? throughZone(p, trail, aim, exit, effort, swing.barrel)
      : waypoint(p, [
          [0, upright],
          [0.3, bunt ? aim : [-0.46 - 0.14 * effort, 0.76, -0.37]],
          [0.44, bunt ? aim : trail],
          [0.54, aim],
          [0.666, bunt ? aim : exit],
          [0.8, bunt ? [-0.23, 0.65, 0.45] : [0.6, 0.56, -0.65]],
          [0.91, bunt ? upright : [0.16, 0.91, 0.22]],
          [1, upright],
        ]);
  const direction = new Vector3(sign * axis[0], axis[1], axis[2]).normalize();
  const grip = new Vector3(sign * handle[0], handle[1], handle[2]);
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
  const wrap =
    swing.hitting && !bunt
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
      const open = MathUtils.smoothstep(swing.exit.airborne, 0, 0.3);
      target.lerp(
        actor.localToWorld(new Vector3(across * 0.275, lead ? 1.025 : 0.91, lead ? 0.313 : 0.118)),
        open,
      );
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
    const outward = direction.clone().cross(target.clone().sub(approach)).multiplyScalar(across);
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
    gripHandle(bones, side, target, direction, outward, pole, wrap);
  }
}
