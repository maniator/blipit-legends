import { RIG_BONES } from "./rig";

/**
 * How the cloth follows the legs around the hips. The models let the outside of the hip go with the
 * thigh all at once, so that in a batting stance it stood out like a shelf. Here it gives way
 * little by little: the waistband stays on the pelvis, and the outside of the thigh only belongs to
 * the leg well below the joint.
 */

/** Heights in metres between which the leg takes over, by how far out: at the crotch and outside. */
const INSIDE = { x: 0.03, top: 0.92, bottom: 0.77 };
const OUTSIDE = { x: 0.17, top: 1.03, bottom: 0.7 };
/** Between the legs the cloth stays put, and gives way to either leg over this many metres. */
const BETWEEN = 0.06;
/** Below the crotch there are only legs. */
const CROTCH = { top: 0.86, bottom: 0.79 };

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const ramp = (value: number, from: number, to: number): number => {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};

/** 0 for cloth that stays with the pelvis … 1 for cloth that goes with the leg on its side. */
export const legShare = (x: number, y: number): number => {
  const out = Math.abs(x);
  const k = clamp((out - INSIDE.x) / (OUTSIDE.x - INSIDE.x));
  const top = INSIDE.top + (OUTSIDE.top - INSIDE.top) * k;
  const bottom = INSIDE.bottom + (OUTSIDE.bottom - INSIDE.bottom) * k;
  const beside = Math.max(ramp(out, 0, BETWEEN), 1 - ramp(y, CROTCH.bottom, CROTCH.top));
  return beside * (1 - ramp(y, bottom, top));
};

const bone = (name: string) => RIG_BONES.indexOf(name);
const [PELVIS, SPINE] = [bone("pelvis"), bone("spine_01")];
const LEGS = { l: [bone("hip_l"), bone("thigh_l")], r: [bone("hip_r"), bone("thigh_r")] } as const;
const OURS = new Set([PELVIS, ...LEGS.l, ...LEGS.r]);

const CLOTH: ReadonlySet<string> = new Set(["pants", "pants_high", "belt", "jersey", "undershirt"]);

/** How much of this applies: between the legs the models' own weights fold best in a crouch. */
const strength = (x: number, y: number): number =>
  Math.max(ramp(Math.abs(x), 0.05, 0.14), ramp(y, 0.9, 0.98));

interface Skinned {
  count: number;
  position: Float32Array;
  skinIndex: Uint8Array;
  skinWeight: Float32Array;
}

export const easeHips = <T extends Skinned>(name: string, part: T): T => {
  if (!CLOTH.has(name)) return part;
  const skinIndex = part.skinIndex.slice();
  const skinWeight = part.skinWeight.slice();
  for (let i = 0; i < part.count; i++) {
    const [x, y] = part.position.subarray(i * 3);
    const carried = new Map<number, number>();
    const carry = (index: number, weight: number) =>
      carried.set(index, (carried.get(index) ?? 0) + weight);
    const mix = strength(x, y);
    let total = 0;
    let spine = 0;
    let ours = true;
    for (let k = i * 4; k < i * 4 + 4; k++) {
      const weight = skinWeight[k];
      if (!weight) continue;
      total += weight;
      if (skinIndex[k] === SPINE) spine += weight;
      else if (!OURS.has(skinIndex[k])) ours = false;
      carry(skinIndex[k], weight * (1 - mix));
    }
    // The knee and the rib cage have weights of their own.
    if (!ours || spine >= total) continue;
    const share = legShare(x, y);
    const [hip, thigh] = LEGS[x < 0 ? "r" : "l"];
    const back = (spine / total) * (1 - share);
    const rest = mix * (1 - back);
    carry(SPINE, mix * back);
    carry(PELVIS, rest * Math.max(0, 1 - 2 * share));
    carry(hip, rest * (1 - Math.abs(1 - 2 * share)));
    carry(thigh, rest * Math.max(0, 2 * share - 1));
    // A vertex holds four bones: the largest ones, made whole again.
    const kept = [...carried].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const sum = kept.reduce((all, [, weight]) => all + weight, 0);
    for (let k = 0; k < 4; k++) {
      const [index, weight] = kept[k] ?? [PELVIS, 0];
      skinIndex[i * 4 + k] = index;
      skinWeight[i * 4 + k] = weight / sum;
    }
  }
  return { ...part, skinIndex, skinWeight };
};
