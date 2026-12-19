import { appearanceForId } from "./appearance";
import { distanceXZ, FIRST_PLANT, FIRST_REACH, headingTo } from "./field";
import { originOf } from "./pursuit";
import type { TurfRun } from "./turf";
import type { BroadcastPlayer, PlayerMotion, Vec3 } from "./types";

export const RETURN_STEP = 0.62;
export const GATHER_POSE = 0.824;

export interface Assignment {
  player: BroadcastPlayer;
  pocket: Vec3;
  source: Vec3;
  base?: number;
  catchAt: number;
  motion: Extract<PlayerMotion, "field" | "catch" | "jump" | "dive" | "slide">;
  releaseAt?: number;
  throwTo?: Vec3;
  tag?: Vec3;
  run?: TurfRun;
  barehand?: boolean;
  /** The cutoff man sets and signals before the outfielder throws. */
  cutoffAt?: number;
}

export function relative(from: Vec3, heading: number, { left = 0, height = 0, forward = 0 }): Vec3 {
  const s = Math.sin(heading),
    c = Math.cos(heading);
  return [from[0] + c * left + s * forward, height, from[2] - s * left + c * forward];
}

/** Locate the fielder behind the receiving hand. Stay on the bag for
 * forces and leave room to drop the mitt across the path on a steal. */
export function stance(a: Assignment) {
  const origin = originOf(a.player);
  const runningBack = !a.base && !a.cutoffAt && a.motion === "catch" && a.pocket[2] > origin[2] + 9;
  let facing =
    a.motion === "dive" || a.motion === "slide" || runningBack
      ? headingTo(origin, a.pocket)
      : headingTo(a.pocket, a.source);
  const forward =
    a.motion === "dive"
      ? -0.99
      : a.motion === "field"
        ? -0.39
        : a.base === 1
          ? FIRST_PLANT - FIRST_REACH
          : a.base
            ? -0.18
            : -0.36;
  const sign = a.player.handedness === "L" ? -1 : 1;
  const backhand = a.motion === "field" && (a.pocket[0] - origin[0]) * sign > 2;
  const left = a.tag
    ? 0
    : sign *
      (a.barehand
        ? 0.18
        : backhand
          ? 0.075
          : a.motion === "dive" || runningBack
            ? -0.37
            : a.base === 1
              ? -0.1
              : -0.12);
  const plant = relative(
    a.pocket,
    facing,
    a.motion === "slide" ? { forward: -0.24, left: -sign * 0.37 } : { forward, left },
  );
  if (a.tag) {
    // Await the throw just outside the running lane. On the second-base
    // side the runner approaches from first; at third from second.
    const side = a.base === 2 ? 1 : -1;
    plant[0] = a.pocket[0] - side * 0.36;
    plant[2] = a.pocket[2] + 0.36;
    facing = headingTo(plant, a.pocket) - sign * 0.23;
  }
  const direction = a.throwTo ? headingTo(plant, a.throwTo) : facing;
  // Keep the throw low on a lateral pickup with room to step through.
  // Exclude quick flips, pitchers, bunts and the pivot on a force.
  const sidearm = !!(
    a.throwTo &&
    a.releaseAt &&
    !a.run &&
    !a.base &&
    !a.barehand &&
    a.player.role === "fielder" &&
    Math.abs(a.pocket[0] - origin[0]) > 5 &&
    distanceXZ(plant, a.throwTo) > 12 &&
    Math.cos(direction - facing) > 0.25
  );
  const step = (a.run && a.releaseAt) || sidearm ? RETURN_STEP : 0;
  // The loaded shoulder travels toward the receiver. Let the forearm
  // open beyond it instead of sending the ball from beside the ear.
  const build = a.motion === "field" && a.releaseAt ? appearanceForId(a.player.id) : undefined;
  const release = relative(
    plant,
    direction,
    build
      ? {
          height: sidearm ? 1.17 * build.height : 1.57 + 0.91 * (build.height - 1.045),
          forward: (sidearm ? 0.634 : a.run ? 0.67 : 0.693) * build.depth + step,
          left: -sign * (sidearm ? 0.535 : 0.292) * build.width,
        }
      : { height: 1.68, forward: 0.52, left: -sign * 0.235 },
  );
  return { plant, direction, release, facing, sign, sidearm };
}

export const releasePoint = (a: Assignment) => stance(a).release;
