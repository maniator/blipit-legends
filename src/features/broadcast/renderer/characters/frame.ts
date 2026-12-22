import REST from "@feat/broadcast/motion/skeletonRest.json";

import type { PartGeometry } from "./assets";
import { RIG_BONES } from "./rig";

/** How much wider than the model, or narrower, by how far along it is measured: [where, share]. */
type Profile = readonly (readonly [at: number, gain: number])[];

/**
 * The avatars are slim people in roomy clothes. A ballplayer has more shoulder, forearm and neck
 * than they do, but the cloth already hides a bigger chest and thigh than his, so those come in.
 * Set against photos of players. Limbs run from 0 at one joint to 1 at the next.
 */
// prettier-ignore
const LIMBS: Record<string, { from: string; to: string; gain: Profile }> = {
  thigh: { from: "thigh_l", to: "calf_l", gain: [[-0.1, -0.34], [0.2, -0.3], [0.45, -0.22], [0.8, -0.1], [1, -0.04]] },
  calf: { from: "calf_l", to: "foot_l", gain: [[0, -0.04], [0.3, 0.04], [0.7, 0], [0.95, 0]] },
  upperarm: { from: "upperarm_l", to: "lowerarm_l", gain: [[0, 0.03], [0.45, 0.1], [1, 0.1]] },
  lowerarm: { from: "lowerarm_l", to: "hand_l", gain: [[0, 0.12], [0.25, 0.2], [0.6, 0.13], [0.95, 0]] },
  neck: { from: "neck_01", to: "head", gain: [[-0.5, 0.16], [0.6, 0.14], [1.1, 0]] },
};
/** The trunk, by height in metres: sideways, forward and backward. */
// prettier-ignore
const TRUNK: Record<"side" | "front" | "back", Profile> = {
  side: [[0.85, -0.32], [0.97, -0.1], [1.1, 0], [1.3, -0.07], [1.45, 0.03], [1.55, 0]],
  front: [[0.9, -0.05], [1.1, 0], [1.35, -0.07], [1.5, 0]],
  back: [[0.82, -0.1], [0.95, -0.02], [1.1, 0.02], [1.35, -0.02], [1.5, 0.03], [1.56, 0]],
};
/**
 * The jersey was draped on a straight body, so it hung like a box. An athlete's narrows to the
 * waist from a broad chest.
 */
// prettier-ignore
const TAPER: Record<"side" | "front" | "back", Profile> = {
  side: [[0.97, 0], [1.06, 0.01], [1.16, -0.04], [1.28, -0.02], [1.37, 0.02], [1.45, 0.02], [1.5, 0]],
  front: [[0.98, 0], [1.05, -0.12], [1.15, -0.13], [1.27, -0.05], [1.36, 0.01], [1.46, 0]],
  back: [[1, 0], [1.13, -0.08], [1.24, 0]],
};
/**
 * What sets a slugger apart from a shortstop, all over: how much wider the one is, and how much
 * narrower the other. The shapes in the model files hardly differ once there are clothes on them.
 */
// prettier-ignore
const GIRTH: Record<string, Profile> = {
  trunk: [[0.85, 0.07], [0.97, 0.08], [1.12, 0.08], [1.35, 0.18], [1.45, 0.11], [1.52, 0]],
  thigh: [[-0.1, 0.08], [0.3, 0.14], [0.8, 0.13], [1, 0.11]],
  calf: [[0, 0.12], [0.3, 0.16], [0.7, 0.08], [0.95, 0]],
  upperarm: [[0, 0.08], [0.45, 0.2], [1, 0.14]],
  lowerarm: [[0, 0.14], [0.25, 0.16], [0.6, 0.1], [0.95, 0]],
};
/** What the heavy have on top of that: a thick waist and a belly over the belt. */
// prettier-ignore
const BELLY: Record<"side" | "front" | "back", Profile> = {
  side: [[0.9, 0], [1.05, 0.15], [1.18, 0.16], [1.36, 0]],
  front: [[0.94, 0], [1.05, 0.2], [1.17, 0.32], [1.38, 0]],
  back: [[0.95, 0], [1.1, 0.1], [1.35, 0]],
};
/** A thigh is deeper than it is wide, so less is taken in from front and back. */
const DEPTH = 0.5;
/** Legs have each other in the way, so they grow less toward the middle. */
const INWARD = 0.45;

const LIMB_OF: Record<string, string> = {
  thigh: "thigh",
  knee: "thigh",
  calf: "calf",
  upperarm: "upperarm",
  shoulder: "upperarm",
  elbow: "upperarm",
  lowerarm: "lowerarm",
  forearm: "lowerarm",
  neck: "neck",
};
const TRUNK_BONES: ReadonlySet<string> = new Set(["pelvis", "spine", "clavicle", "hip"]);
/** For every bone, the limb it belongs to, or the trunk, or null for heads, hands and feet. */
const REGIONS = RIG_BONES.map((name) => {
  const stem = name.split("_")[0];
  return TRUNK_BONES.has(stem) ? "trunk" : (LIMB_OF[stem] ?? null);
});

const at = (profile: Profile, where: number): number => {
  const next = profile.findIndex(([x]) => x >= where);
  if (next === 0) return profile[0][1];
  if (next < 0) return profile[profile.length - 1][1];
  const [[a, from], [b, to]] = [profile[next - 1], profile[next]];
  const t = (where - a) / (b - a);
  return from + (to - from) * t * t * (3 - 2 * t);
};

const joint = (name: string): readonly number[] =>
  (REST.bones as Record<string, { position: number[] }>)[name].position;
const SEGMENTS = Object.fromEntries(
  Object.entries(LIMBS).map(([name, { from, to }]) => {
    const start = joint(from);
    const along = joint(to).map((v, k) => v - start[k]);
    return [name, { start, along, square: along.reduce((n, d) => n + d * d, 0) }];
  }),
);
const SPINE_Z = -0.02;

const ramp = (value: number, from: number, to: number): number => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

const pushFromLimb = (
  limb: string,
  [x, y, z]: readonly number[],
  gain: Profile = LIMBS[limb].gain,
): readonly number[] => {
  const { start, along, square } = SEGMENTS[limb];
  const from = [x - start[0], y - start[1], z - start[2]];
  const t = from.reduce((n, d, k) => n + d * along[k], 0) / square;
  const wider = at(gain, t);
  return from.map((d, k) => (d - along[k] * t) * wider);
};

/** Where the legs meet, nothing may cross over to the other side. */
const apart = (
  region: string,
  point: readonly number[],
  push: readonly number[],
): readonly number[] => {
  const leg = region === "thigh" || region === "calf";
  const room = ramp(point[0], 0, 0.04);
  return leg && push[0] < 0 ? [push[0] * INWARD * room, push[1], push[2]] : push;
};

/** How far a point of the left half moves out from the bones that carry it. */
const pushFrom = (region: string, point: readonly number[]): readonly number[] => {
  if (region === "trunk" || region === "neck") {
    const [x, y, z] = point;
    const deep = z - SPINE_Z;
    const trunk = [x * at(TRUNK.side, y), 0, deep * at(deep > 0 ? TRUNK.front : TRUNK.back, y)];
    // Skin and collar are carried by different bones, but have to widen as one.
    const neck = pushFromLimb("neck", point);
    const share = ramp(y, 1.47, 1.55) * (1 - ramp(x, 0.1, 0.16));
    return trunk.map((d, k) => d + (neck[k] - d) * share);
  }
  const [x, y, z] = pushFromLimb(region, point);
  return apart(region, point, [x, y, region === "thigh" ? z * DEPTH : z]);
};

const girthFrom = (region: string, point: readonly number[]): readonly number[] => {
  const gain = GIRTH[region];
  if (!gain) return [0, 0, 0];
  if (region !== "trunk") return apart(region, point, pushFromLimb(region, point, gain));
  const [x, y, z] = point;
  return [x * at(gain, y), 0, (z - SPINE_Z) * at(gain, y)];
};

const trunkFrom =
  ({ side, front, back }: typeof TRUNK) =>
  (region: string, [x, y, z]: readonly number[]): readonly number[] => {
    if (region !== "trunk") return [0, 0, 0];
    const deep = z - SPINE_Z;
    return [x * at(side, y), 0, deep * at(deep > 0 ? front : back, y)];
  };
const taperFrom = trunkFrom(TAPER);
const bellyFrom = trunkFrom(BELLY);

/** 1 for everything from the hips down, 0 above the belt. */
const below = (region: string, y: number): number =>
  region === "thigh" || region === "calf" ? 1 : region === "trunk" ? 1 - ramp(y, 0.97, 1.07) : 0;
const share =
  (part: (region: string, y: number) => number): typeof pushFrom =>
  (region, point) => {
    const amount = part(region, point[1]);
    return amount ? pushFrom(region, point).map((d) => d * amount) : [0, 0, 0];
  };
const upperFrom = share((region, y) => 1 - below(region, y));
const lowerFrom = share(below);

type Push = typeof pushFrom;
const known = new Map<Push, WeakMap<PartGeometry, Float32Array>>([
  [upperFrom, new WeakMap()],
  [lowerFrom, new WeakMap()],
  [taperFrom, new WeakMap()],
  [girthFrom, new WeakMap()],
  [bellyFrom, new WeakMap()],
]);

const offsetsOf = (part: PartGeometry, from: Push): Float32Array => {
  const kept = known.get(from)!.get(part);
  if (kept) return kept;
  const out = new Float32Array(part.count * 3);
  for (let i = 0; i < part.count; i++) {
    const [x, y, z] = part.position.subarray(i * 3, i * 3 + 3);
    const side = x < 0 ? -1 : 1;
    const total = part.skinWeight.subarray(i * 4, i * 4 + 4).reduce((n, w) => n + w, 0) || 1;
    for (let k = 0; k < 4; k++) {
      const region = REGIONS[part.skinIndex[i * 4 + k]];
      const weight = part.skinWeight[i * 4 + k] / total;
      if (!region || !weight) continue;
      const push = from(region, [x * side, y, z]);
      out[i * 3] += push[0] * side * weight;
      out[i * 3 + 1] += push[1] * weight;
      out[i * 3 + 2] += push[2] * weight;
    }
  }
  known.get(from)!.set(part, out);
  return out;
};

/** Where every vertex of a part goes when its wearer has a ballplayer's back, arms and neck. */
export const ballplayerOffsets = (part: PartGeometry): Float32Array => offsetsOf(part, upperFrom);
/** The same for the seat and legs. Everybody gets all of it: how they differ is in GIRTH. */
export const legOffsets = (part: PartGeometry): Float32Array => offsetsOf(part, lowerFrom);
/** The same for an athlete's waist. */
export const waistOffsets = (part: PartGeometry): Float32Array => offsetsOf(part, taperFrom);
/** The same for someone who is bigger all over. */
export const girthOffsets = (part: PartGeometry): Float32Array => offsetsOf(part, girthFrom);
/** The same for a belly. */
export const bellyOffsets = (part: PartGeometry): Float32Array => offsetsOf(part, bellyFrom);

/** How much of that frame someone has: 1 is an ordinary big leaguer. */
export const frameOf = ({ heavy = 0, lean = 0, power = 0 }: Readonly<Record<string, number>>) =>
  0.85 + 0.6 * power + 0.75 * heavy - 0.55 * lean;

/** How much of that waist: heavy players fill their jerseys. */
export const waistOf = ({ heavy = 0, power = 0 }: Readonly<Record<string, number>>) =>
  Math.max(0, 1 + 0.25 * power - 1.7 * heavy);

/** How much bigger all over: 0 is an ordinary big leaguer, and lean ones are below that. */
export const girthOf = ({ heavy = 0, lean = 0, power = 0 }: Readonly<Record<string, number>>) =>
  power + 0.4 * heavy - 0.75 * lean - 0.15;
