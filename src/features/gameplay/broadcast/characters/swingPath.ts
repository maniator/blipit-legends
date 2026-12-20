import { MathUtils, type Object3D, Vector3 } from "three";

import { waypoint } from "../model/field";
import { CONTACT } from "../model/hitting";
import type { HandTargets, Vec3 } from "../model/types";
import type { Stance } from "./hitter";
import type { AnimationName } from "./types";

export interface SwingPath {
  animation: AnimationName;
  progress: number;
  leftHanded: boolean;
  hitting?: HandTargets["hitting"];
  barrel?: HandTargets["barrel"];
  stance: Stance;
}

type StrokeKey = readonly [phase: number, position: Vec3, velocity?: Vec3];

/** A common derivative on both sides of a key lets the hands lead the
 * barrel without coming to rest at launch, impact or extension. Velocities
 * are per unit of swing phase so the same motion works on a replay seek. */
function stroke(p: number, keys: readonly StrokeKey[]): Vec3 {
  for (let i = 1; i < keys.length; i++) {
    const [end, to, exit] = keys[i];
    if (p > end) continue;
    const [start, from, entry] = keys[i - 1];
    const span = end - start;
    const t = (p - start) / span;
    const advance = t * t * (3 - 2 * t);
    const position = (axis: number) =>
      MathUtils.lerp(from[axis], to[axis], advance) +
      span * t * (1 - t) * ((1 - t) * (entry?.[axis] ?? 0) - t * (exit?.[axis] ?? 0));
    return [position(0), position(1), position(2)];
  }
  return keys[keys.length - 1][1];
}

// Link each Cartesian shaft key to the matching angular velocity in the zone.
const turnRate = 5.5;
const entryTiltRate = -3;
const exitTiltRate = 2;
const shaftVelocity = ([x, , z]: Vec3, tilt: number): Vec3 => [
  turnRate * z,
  tilt * Math.hypot(x, z),
  -turnRate * x,
];

/** Interpolate angle through the zone. A square collision transfers some
 * of the barrel's momentum to the ball, while a miss or graze carries
 * the incoming speed straight through into the finish. */
function throughZone(
  p: number,
  from: Vec3,
  aim: Vec3,
  to: Vec3,
  effort: number,
  surface: SwingPath["barrel"],
): Vec3 {
  const before = p < 0.54;
  const span = before ? 0.1 : 0.126;
  const t = before ? (p - 0.44) / span : (p - 0.54) / span;
  const bearing = (v: Vec3) => Math.atan2(v[0], v[2]);
  const advance = MathUtils.smoothstep(t, 0, 1);
  const start = before ? from : aim;
  const end = before ? aim : to;
  const retained =
    before || !surface || surface === "glance" ? 1 : surface === "ground" ? 0.7 : 0.85;
  const speed = (30.4 + 1.7 * effort) * span * retained;
  const tangent = before ? t * t * (t - 1) : t * (1 - t) ** 2;
  const outer = span * (before ? t * (1 - t) ** 2 : t * t * (t - 1));
  const angle =
    MathUtils.lerp(bearing(start), bearing(end), advance) + speed * tangent + turnRate * outer;
  const slope = (v: Vec3) => v[1] / Math.hypot(v[0], v[2]);
  const tilt =
    MathUtils.lerp(slope(start), slope(end), advance) +
    (before ? entryTiltRate : exitTiltRate) * outer;
  return [Math.sin(angle), tilt, Math.cos(angle)];
}

// Approximate the surface normal in the plane across the barrel. Backward
// deflections graze the top, while a grounder comes off the lower half.
const impactTilt = { ground: -0.35, line: 0.21, fly: 0.65, deep: 0.5, pop: 1.19, glance: 1.54 };

/** Hands start over the rear shoulder. The barrel trails the hands, crosses
 * the plate on the typed contact frame, then wraps around the lead shoulder.
 * All targets are in the hitter's stance frame, mirrored for lefties. */
export function batPath(actor: Object3D, swing: SwingPath) {
  const { animation, progress, leftHanded } = swing;
  const sign = leftHanded ? -1 : 1;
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
  const upright: Vec3 = [-0.27 + tilt + 0.16 * waggle, 0.934, -0.179 - 0.074 * waggle];
  if (p === 0) return frame(ready, upright);
  // Swing over a low pitch and under a high one. Dropping an already
  // low barrel farther would pull the lead hand past the knob.
  const location = swing.hitting?.location ?? CONTACT;
  const drop = CONTACT[1] - location[1];
  const over = drop > 0.105;
  const inside = location[0] * sign;
  // Let the knob lead the barrel, particularly on a late miss, so the
  // front elbow can clear the chest while the bat trails the hands.
  const aim: Vec3 = bunt
    ? [0, -0.16 - 0.42 * drop, 0.987]
    : animation === "miss"
      ? [-0.33, over ? -0.32 : -0.58, 0.812]
      : [-0.115 + inside * 0.47, -0.32 - 0.88 * drop, 0.945];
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
  const missed = animation === "miss";
  if (missed) {
    impact.y += over ? 0.145 : -0.145;
    // On an undercut keep the handle close as the hands start to roll.
    if (!over) impact.z -= 0.027;
  }
  const knob = impact.addScaledVector(new Vector3(...aim).normalize(), -0.625).toArray();
  const effort =
    swing.hitting?.approach === "protect" ? -1 : swing.hitting?.approach === "drive" ? 1 : 0;
  // Recover in front of the chest before returning to the rear shoulder.
  // On a bunt the bat pulls back directly, without a wraparound finish.
  const handle = bunt
    ? waypoint(p, [
        [0, ready],
        [0.3, knob],
        [0.7, knob],
        [0.81, [-0.04, 1.36, 0.353]],
        [0.935, ready],
      ])
    : stroke(p, [
        [0, ready],
        [0.3, [-0.205 - 0.035 * effort, 1.395 + high * 0.5, 0.335], [0.21, -0.35, 0.38]],
        [0.44, [-0.012, 1.31, 0.448], [1.94, -0.63, 0.68]],
        [0.54, knob, missed ? [1.85, 0, -1.55] : [2.88 + 0.25 * effort, 0, -0.32]],
        [
          0.658,
          // Fold the hands back toward the lead shoulder as the barrel
          // comes around. A locked trail elbow steers the forearm through the knob.
          [0.35, 1.315 + 0.081 * effort + 0.56 * Math.max(0, -drop), 0.271],
          [1.22, 1.45, -1.25],
        ],
        [0.81, [0.275, 1.53, 0.159], [-1.5, 0, 0.59]],
        [0.935, [0.045, 1.49, 0.387], [-2.3, -0.7, 0.25]],
        [1, ready],
      ]);
  const trail: Vec3 = [-0.93, 0.105, 0.12];
  const exit: Vec3 = [0.94, 0.12 + 0.14 * effort, 0.144 - 0.112 * effort];
  const axis =
    !bunt && p >= 0.44 && p <= 0.666
      ? throughZone(p, trail, aim, exit, effort, swing.barrel)
      : stroke(p, [
          [0, upright],
          [
            0.3,
            bunt ? aim : [-0.46 - 0.14 * effort, 0.76, -0.37],
            bunt ? undefined : [-1.5, -1.4, 0.8],
          ],
          [0.44, bunt ? aim : trail, bunt ? undefined : shaftVelocity(trail, entryTiltRate)],
          [0.54, aim],
          [0.666, bunt ? aim : exit, bunt ? undefined : shaftVelocity(exit, exitTiltRate)],
          [0.8, bunt ? [-0.23, 0.65, 0.45] : [0.6, 0.56, -0.65]],
          [0.91, bunt ? upright : [0.16, 0.91, 0.22]],
          [1, upright],
        ]);
  return frame(handle, axis);
  function frame(handle: Vec3, axis: Vec3) {
    const direction = new Vector3(sign * axis[0], axis[1], axis[2]).normalize();
    const grip = new Vector3(sign * handle[0], handle[1], handle[2]);
    return { p, bunt, direction, grip };
  }
}
