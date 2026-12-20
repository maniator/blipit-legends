import { appearanceForId } from "./appearance";
import { distanceXZ, FIRST_PLANT, FIRST_REACH, FORCE_REACH, headingTo } from "./field";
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
  /** Flight time for a short underhand feed on a force. */
  flipSeconds?: number;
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

/** Carry the receiving target with the last turn of the shoulders. */
export function carryPocket(pocket: Vec3, plant: Vec3, turn: number): Vec3 {
  const x = pocket[0] - plant[0],
    z = pocket[2] - plant[2];
  return relative(plant, turn, { left: x, forward: z, height: pocket[1] });
}

/** Plant relative to the receiving pocket, in metres. Mirror the lateral
 * offset for a left-handed thrower and keep the pivot foot on the pad. */
function receivingOffset(a: Assignment, runningBack: boolean, sign: number, facing: number) {
  if (a.motion === "dive") {
    // On a retreating dive the open web points back over the shoulder.
    // Cover that extra distance with the body so the elbow can stay soft.
    const alignment = Math.cos(headingTo(a.pocket, a.source) - facing);
    const carry = Math.max(0, 0.075 - 0.105 * alignment);
    const { depth } = appearanceForId(a.player.id);
    return { forward: (-0.965 + carry) * depth, left: -0.37 };
  }
  if (a.motion === "slide") return { forward: -0.24, left: -0.37 };
  if (a.motion === "field") {
    if (a.barehand) return { forward: -0.52, left: 0.065 };
    const across = (a.pocket[0] - originOf(a.player)[0]) * sign > 2;
    return { forward: -0.39, left: across ? 0.075 : -0.12 };
  }
  if (a.base === 1) return { forward: FIRST_PLANT - FIRST_REACH, left: -0.1 };
  if (a.base) return { forward: -0.18 - FORCE_REACH, left: -0.12 };
  // Keep running catches close enough to reach across the shoulder.
  const forward = runningBack ? -0.245 : a.motion === "jump" ? -0.301 : -0.355;
  return { forward, left: a.cutoffAt ? -0.2 : -0.303 };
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
  const sign = a.player.handedness === "L" ? -1 : 1;
  // On a long lateral chase to the throwing side, open both cleats
  // into the lane and leave the interception outside the lead knee.
  const backhand =
    a.motion === "field" &&
    !a.run &&
    !a.barehand &&
    !!a.releaseAt &&
    a.player.role === "fielder" &&
    (a.pocket[0] - origin[0]) * sign > 7;
  if (backhand) facing -= sign * 0.46;
  if (a.barehand && a.throwTo) {
    // Open the last two steps towards the target. For a force directly
    // behind the pitcher, turn over the glove side on either arm.
    const turn = headingTo(a.pocket, a.throwTo) - facing;
    const angle = Math.atan2(Math.sin(turn), Math.cos(turn));
    facing += Math.abs(angle) > 2.55 ? sign * 1.12 : angle * 0.41;
  }
  const { forward, left } = backhand
    ? { forward: -0.57, left: 0.52 }
    : receivingOffset(a, runningBack, sign, facing);
  const plant = relative(a.pocket, facing, { forward, left: sign * left });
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
    a.flipSeconds && build
      ? {
          height: 1.02 * build.height,
          forward: 0.585 * build.depth,
          left: -sign * 0.32 * build.width,
        }
      : build
        ? {
            height: sidearm ? 1.17 * build.height : 1.57 + 0.91 * (build.height - 1.045),
            forward: (sidearm ? 0.634 : a.run ? 0.67 : 0.693) * build.depth + step,
            left: -sign * (sidearm ? 0.535 : 0.292) * build.width,
          }
        : { height: 1.68, forward: 0.52, left: -sign * 0.235 },
  );
  return { plant, direction, release, facing, sign, sidearm, backhand };
}

export const releasePoint = (a: Assignment) => stance(a).release;
