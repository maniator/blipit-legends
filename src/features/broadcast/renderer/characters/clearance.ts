import REST from "@feat/broadcast/motion/skeletonRest.json";
import { Quaternion, Vector3 } from "three";

import type { BatCarry } from "../types";
import type { PartGeometry } from "./assets";
import { applyShapes } from "./shape";

/**
 * Keeps a hanging bat out of its owner's legs. Movements are made for an average body, and on a
 * bigger one the same hand position puts the barrel inside the thigh.
 */

const RINGS = 9;
const SECTORS = 16;
export const LEG_BONES = ["thigh_l", "calf_l", "thigh_r", "calf_r"] as const;
export type LegBone = (typeof LEG_BONES)[number];

/** How far one leg bone's clothes reach, by how far along it and in which direction. */
export interface Limb {
  start: Vector3;
  along: Vector3;
  /** Metres from the bone; `RINGS` rows of `SECTORS`. */
  reach: Float32Array;
}

const jointOf = (name: string): Vector3 =>
  new Vector3(...(REST.bones as unknown as Record<string, { position: [number, number, number] }>)[name].position); // prettier-ignore

/** Rows run past both joints a little, so that a bend leaves no gap. */
const [ABOVE, BELOW] = [-0.12, 1.08];
const rowOf = (t: number): number => ((t - ABOVE) / (BELOW - ABOVE)) * (RINGS - 1);
const turnOf = (x: number, z: number): number =>
  ((Math.atan2(z, x) / (2 * Math.PI) + 1) % 1) * SECTORS;

/** Points across every triangle, as x, y, z: the corners alone are too far apart for an outline. */
const STEPS = 4;
const surface = (position: Float32Array, index: Uint16Array): Float32Array => {
  const each = ((STEPS + 1) * (STEPS + 2)) / 2;
  const points = new Float32Array(index.length * each);
  let n = 0;
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3];
    for (let u = 0; u <= STEPS; u++)
      for (let v = 0; v <= STEPS - u; v++)
        for (let k = 0; k < 3; k++)
          points[n++] =
            (position[a + k] * (STEPS - u - v) + position[b + k] * u + position[c + k] * v) / STEPS;
  }
  return points;
};

const measure = (points: Float32Array, bone: LegBone): Limb => {
  const [limb, side] = bone.split("_");
  const start = jointOf(bone);
  const along = jointOf(`${limb === "thigh" ? "calf" : "foot"}_${side}`).sub(start);
  const reach = new Float32Array(RINGS * SECTORS);
  const sign = side === "l" ? 1 : -1;
  const from = new Vector3();
  for (let i = 0; i < points.length; i += 3) {
    if (points[i] * sign <= 0) continue;
    from.set(points[i], points[i + 1], points[i + 2]).sub(start);
    const t = from.dot(along) / along.lengthSq();
    const row = Math.round(rowOf(t));
    if (row < 0 || row >= RINGS) continue;
    from.addScaledVector(along, -t);
    const cell = row * SECTORS + (Math.round(turnOf(from.x, from.z)) % SECTORS);
    reach[cell] = Math.max(reach[cell], from.length());
  }
  return { start, along, reach };
};

/** The legs of someone with this build, in their trousers. */
export const measureLegs = (
  pants: PartGeometry,
  shapes: Readonly<Record<string, number>>,
): Record<LegBone, Limb> => {
  const points = surface(applyShapes(pants, shapes).position, pants.index);
  return Object.fromEntries(LEG_BONES.map((bone) => [bone, measure(points, bone)])) as Record<
    LegBone,
    Limb
  >;
};

/** How far inside a leg a point of its rest pose is, in metres; negative outside. */
export const depthIn = ({ start, along, reach }: Limb, point: Vector3, away: Vector3): number => {
  away.copy(point).sub(start);
  const t = away.dot(along) / along.lengthSq();
  const row = rowOf(t);
  if (row < 0 || row > RINGS - 1) return -Infinity;
  away.addScaledVector(along, -t);
  const turn = turnOf(away.x, away.z);
  const [r, s] = [Math.min(RINGS - 2, Math.floor(row)), Math.floor(turn)];
  const at = (a: number, b: number) => reach[a * SECTORS + (b % SECTORS)];
  const blend = (a: number) => at(a, s) + (at(a, s + 1) - at(a, s)) * (turn - s);
  const depth = blend(r) + (blend(r + 1) - blend(r)) * (row - r) - away.length();
  away.normalize();
  return depth;
};

/** Metres from the hand along the bat, and how thick it is there. */
const BAT = [0.1, 0.15, 0.25, 0.35, 0.45, 0.55, 0.65, 0.72].map(
  (from) => [from, 0.013 + 0.021 * Math.min(1, from / 0.55)] as const,
);
const ROUNDS = 8;
/** Radians the bat may be turned altogether: past that a movement means what it does. */
const MOST = 0.45;
/** Metres over which a leg starts to count, from its ends. */
const END = 0.05;

export interface PosedLimb {
  limb: Limb;
  /** Where the bone's upper joint is now, and how it is turned from its rest pose. */
  at: Vector3;
  turn: Quaternion;
}

const point = new Vector3();
const away = new Vector3();
const push = new Vector3();
const back = new Quaternion();
const first = new Vector3();
const ramp = (value: number, from: number, to: number): number =>
  Math.min(1, Math.max(0, (value - from) / (to - from)));

/** How far the bat has to turn outward to leave these limbs, in radians. */
const turnNeeded = (
  along: Vector3,
  hand: Vector3,
  limbs: readonly PosedLimb[],
  outward: Vector3,
): number => {
  let angle = 0;
  for (const { limb, at, turn } of limbs) {
    back.copy(turn).invert();
    for (const [from, thick] of BAT) {
      point.copy(hand).addScaledVector(along, from).sub(at).applyQuaternion(back).add(limb.start);
      const depth = depthIn(limb, point, away) + thick;
      if (depth <= 0) continue;
      const length = limb.along.length();
      const t = point.sub(limb.start).dot(limb.along) / limb.along.lengthSq();
      const ends = Math.min(t - ABOVE, BELOW - t) * length;
      // Only the outside of the leg pushes. A leg that swings through the bat from the other side
      // lets it pass, as turning it all the way around would throw it across in a single picture.
      const outside = ramp(away.applyQuaternion(turn).dot(outward), 0, 0.4);
      angle = Math.max(angle, (depth / from) * outside * ramp(ends, 0, END));
    }
  }
  return angle;
};

/**
 * Turns a bat held at `hand` far enough outward to lie against the leg on that side, not in it.
 * `outward` points from the other leg to this one. The answer depends on this moment alone and
 * changes with it without a break.
 */
export const clearOfLeg = (
  along: Vector3,
  hand: Vector3,
  limbs: readonly PosedLimb[],
  outward: Vector3,
): Vector3 => {
  first.copy(along);
  for (let round = 0; round < ROUNDS; round++) {
    const angle = turnNeeded(along, hand, limbs, outward);
    if (angle < 1e-4) break;
    push.copy(outward).addScaledVector(along, -outward.dot(along));
    along.addScaledVector(push, Math.min(angle, 0.15)).normalize();
  }
  const turned = first.angleTo(along);
  if (turned > MOST) along.lerp(first, 1 - MOST / turned).normalize();
  return along;
};

/** Metres a second at which the bat starts to follow the movement alone, and does so entirely. */
export const STROLL = [1.2, 2] as const;
const EASE = 8;

/**
 * Seconds since the last picture, for something that eases into place. Each play starts its own
 * clock, and nothing may jump when the next one begins; a step back in a replay starts afresh.
 */
export const sinceLast = (at: number | null, { time, opens }: BatCarry): number => {
  if (at === null) return Infinity;
  if (time >= at) return time - at;
  return opens ? 1 / 30 : Infinity;
};

/** A correction that comes and goes gently, as the hand and legs may move fast. */
export class EasedOffset {
  private readonly value = new Vector3();
  private at: number | null = null;

  reset(): void {
    this.at = null;
  }

  /** Replaces `target` with where the correction is by now. A leap in time starts afresh. */
  ease(target: Vector3, carry?: BatCarry): void {
    if (!carry) return;
    const { time, pace } = carry;
    target.multiplyScalar(1 - ramp(pace, ...STROLL));
    const passed = sinceLast(this.at, carry);
    this.at = time;
    const share = passed > 0.5 ? 1 : 1 - Math.exp(-passed * EASE);
    target.copy(this.value.lerp(target, share));
  }
}
