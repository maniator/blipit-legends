import REST from "@feat/broadcast/motion/skeletonRest.json";
import { Quaternion, Vector3 } from "three";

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

/** Points across every triangle: the corners alone are too far apart to outline a leg. */
const STEPS = 4;
const surface = (position: Float32Array, index: Uint16Array): Vector3[] => {
  const corner = (i: number) => new Vector3().fromArray(position, index[i] * 3);
  const points: Vector3[] = [];
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [corner(i), corner(i + 1).sub(corner(i)), corner(i + 2).sub(corner(i))];
    for (let u = 0; u <= STEPS; u++)
      for (let v = 0; v <= STEPS - u; v++)
        points.push(
          a
            .clone()
            .addScaledVector(b, u / STEPS)
            .addScaledVector(c, v / STEPS),
        );
  }
  return points;
};

const measure = (points: readonly Vector3[], bone: LegBone): Limb => {
  const [limb, side] = bone.split("_");
  const start = jointOf(bone);
  const along = jointOf(`${limb === "thigh" ? "calf" : "foot"}_${side}`).sub(start);
  const reach = new Float32Array(RINGS * SECTORS);
  const sign = side === "l" ? 1 : -1;
  const from = new Vector3();
  for (const point of points) {
    if (point.x * sign <= 0) continue;
    const t = from.copy(point).sub(start).dot(along) / along.lengthSq();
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
const BAT = [0.15, 0.25, 0.35, 0.45, 0.55, 0.65, 0.72].map(
  (from) => [from, 0.013 + 0.021 * Math.min(1, from / 0.55)] as const,
);
const ROUNDS = 6;
/** Radians the bat may be turned altogether: past that a movement means what it does. */
const MOST = 0.5;

export interface PosedLimb {
  limb: Limb;
  /** Where the bone's upper joint is now, and how it is turned from its rest pose. */
  at: Vector3;
  turn: Quaternion;
}

const point = new Vector3();
const away = new Vector3();
const worst = new Vector3();
const back = new Quaternion();
const first = new Vector3();

/** Turns a bat held at `hand` just far enough for it to lie against the legs, not in them. */
export const clearOfLegs = (along: Vector3, hand: Vector3, legs: readonly PosedLimb[]): Vector3 => {
  first.copy(along);
  for (let round = 0; round < ROUNDS; round++) {
    let angle = 0;
    for (const [from, thick] of BAT) {
      for (const { limb, at, turn } of legs) {
        point.copy(hand).addScaledVector(along, from).sub(at);
        point.applyQuaternion(back.copy(turn).invert()).add(limb.start);
        const needed = (depthIn(limb, point, away) + thick) / from;
        if (needed <= angle) continue;
        angle = needed;
        worst.copy(away).applyQuaternion(turn);
      }
    }
    if (angle < 0.002) break;
    worst.addScaledVector(along, -worst.dot(along));
    if (worst.lengthSq() < 1e-6) break;
    along.addScaledVector(worst.normalize(), Math.min(angle, 0.2)).normalize();
  }
  const turned = first.angleTo(along);
  if (turned > MOST) along.lerp(first, 1 - MOST / turned).normalize();
  return along;
};
