import { BufferAttribute, type BufferGeometry } from "three";

import { between, pick } from "../variety";

/**
 * How slim or heavy each spectator is. The photographed people are nearly all slim, so every point
 * of a body gets a move of its own towards somebody heavier, and each person takes a share of it in
 * the shader: a negative one for the slim. Nothing is downloaded for it.
 */

export interface Build {
  /** From −1, slight, through 0, as photographed, to 1, heavy all over. */
  girth: number;
  /** From 0, flat, to 1, a belly over the belt. */
  belly: number;
}

/** The slightest anybody gets. */
export const SLIGHTEST = -0.8;
/** Children only differ a little, and none has a belly. */
const CHILDLIKE = 0.35;
/** Steps in which the shader is told either of them. */
export const BUILD_STEPS = 63;

/** Bones in `scripts/ballpark/fans/skeleton.py`, for the left side; the right has its own. */
const SIDES = [
  { upperarm: 7, lowerarm: 8, hand: 9, thigh: 14, calf: 15, foot: 16 },
  { upperarm: 11, lowerarm: 12, hand: 13, thigh: 17, calf: 18, foot: 19 },
] as const;
const THIGHS: readonly number[] = SIDES.map((bone) => bone.thigh);
/** Pelvis, spine, neck, head and shoulder blades. */
const TRUNK: ReadonlySet<number> = new Set([0, 1, 2, 3, 4, 5, 6, 10]);

/** How much wider, by how far along it is measured: [where, share]. */
type Profile = readonly (readonly [at: number, gain: number])[];

/**
 * The trunk of somebody at girth 1, by height as a share of the person's own. It ends at the cheeks,
 * below sunglasses and caps.
 */
// prettier-ignore
const SIDE: Profile = [[0.44, 0.11], [0.53, 0.2], [0.6, 0.29], [0.68, 0.25], [0.75, 0.17], [0.81, 0.09], [0.85, 0.16], [0.88, 0.13], [0.925, 0]];
// prettier-ignore
const FRONT: Profile = [[0.46, 0.05], [0.53, 0.18], [0.6, 0.34], [0.68, 0.28], [0.75, 0.16], [0.82, 0.06], [0.855, 0.1], [0.885, 0]];
/** A belly is fullest over the belt and gone at the ribs: metres on a person of 1.8. */
const BELLY: Profile = [[0.48, 0], [0.6, 0.082], [0.65, 0.068], [0.75, 0]]; // prettier-ignore
/** Limbs run from 0 at one joint to 1 at the next. */
// prettier-ignore
const LIMBS = {
  thigh: [[0, 0.1], [0.3, 0.16], [0.8, 0.12], [1, 0.06]],
  calf: [[0, 0.06], [0.3, 0.14], [0.7, 0.07], [0.9, 0]],
  upperarm: [[0, 0.08], [0.4, 0.28], [1, 0.16]],
  lowerarm: [[0, 0.16], [0.3, 0.18], [0.7, 0.07], [0.9, 0]],
} as const satisfies Record<string, Profile>;
/** Heights between which the trunk hands over to the legs. */
const [LEGS, HIPS] = [0.44, 0.52];
/** Hands rest on the top of a thigh, so that hardly moves. */
const THIGH_TOP = 0.1;

const at = (profile: Profile, where: number): number => {
  if (where <= profile[0]![0]) return profile[0]![1];
  for (let k = 1; k < profile.length; k++) {
    const [b, to] = profile[k]!;
    if (where > b) continue;
    const [a, from] = profile[k - 1]!;
    const t = (where - a) / (b - a);
    return from + (to - from) * t * t * (3 - 2 * t);
  }
  return profile[profile.length - 1]![1];
};

const ramp = (value: number, from: number, to: number): number => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** Tens of thousands of points pass through here while a park opens, so moves are added up in place. */
type Vector = [x: number, y: number, z: number];

interface Limb {
  start: Vector;
  along: Vector;
  square: number;
  gain: Profile;
  leg: boolean;
}

/** What one body needs to know about itself, taken from its most detailed level. */
interface Figure {
  stature: number;
  /** How far forward its spine is, and its front at the belt. */
  spine: number;
  front: number;
  limbs: readonly (Limb | undefined)[];
}

const isCore = (bone: number): boolean => TRUNK.has(bone) || THIGHS.includes(bone);

/** Middles of the joints, found where the skin follows the two bones that meet there. */
const limbsOf = (body: BufferGeometry, units: number): Figure["limbs"] => {
  const rest = body.getAttribute("position");
  const skin = body.getAttribute("skin");
  const above = new Map<number, (bone: number) => boolean>(
    SIDES.flatMap((s) => [
      [s.upperarm, (bone) => TRUNK.has(bone)],
      [s.lowerarm, (bone) => bone === s.upperarm],
      [s.hand, (bone) => bone === s.lowerarm],
      [s.thigh, (bone) => TRUNK.has(bone)],
      [s.calf, (bone) => bone === s.thigh],
      [s.foot, (bone) => bone === s.calf],
    ]),
  );
  const sums = new Map([...above.keys()].map((bone) => [bone, [0, 0, 0, 0]]));
  for (let i = 0; i < rest.count; i++) {
    const share = skin.getZ(i) / 255;
    // Most where the two bones pull equally.
    const weight = share * (1 - share);
    if (!weight) continue;
    const [a, b] = [skin.getX(i), skin.getY(i)];
    const joint = above.get(a)?.(b) ? a : above.get(b)?.(a) ? b : null;
    if (joint === null) continue;
    const sum = sums.get(joint)!;
    sum[0]! += rest.getX(i) * weight;
    sum[1]! += rest.getY(i) * weight;
    sum[2]! += rest.getZ(i) * weight;
    sum[3]! += weight * units;
  }
  const joint = (bone: number): Vector => {
    const [x, y, z, all] = sums.get(bone) as [number, number, number, number];
    return [x / (all || 1), y / (all || 1), z / (all || 1)];
  };
  const limbs: (Limb | undefined)[] = [];
  const add = (bone: number, next: number, gain: Profile, leg: boolean): void => {
    const [start, end] = [joint(bone), joint(next)];
    const along: Vector = [end[0] - start[0], end[1] - start[1], end[2] - start[2]];
    limbs[bone] = { start, along, square: along[0] ** 2 + along[1] ** 2 + along[2] ** 2 || 1, gain, leg }; // prettier-ignore
  };
  for (const s of SIDES) {
    add(s.upperarm, s.lowerarm, LIMBS.upperarm, false);
    add(s.lowerarm, s.hand, LIMBS.lowerarm, false);
    add(s.thigh, s.calf, LIMBS.thigh, true);
    add(s.calf, s.foot, LIMBS.calf, true);
  }
  return limbs;
};

/** How far forward somebody reaches at the belt, arms aside. */
const frontOf = (body: BufferGeometry, stature: number, units: number): number => {
  const rest = body.getAttribute("position");
  const skin = body.getAttribute("skin");
  let most = 0.05;
  for (let i = 0; i < rest.count; i++) {
    const height = rest.getY(i) / units / stature;
    if (height > 0.55 && height < 0.65 && TRUNK.has(skin.getX(i)))
      most = Math.max(most, rest.getZ(i) / units);
  }
  return most;
};

/** Adds this share of a limb's move at a point. */
const addLimb = (to: Vector, limb: Limb, [x, y, z]: Vector, share: number): void => {
  const { start, along, square, gain, leg } = limb;
  const [dx, dy, dz] = [x - start[0], y - start[1], z - start[2]];
  const t = (dx * along[0] + dy * along[1] + dz * along[2]) / square;
  const wider = at(gain, t) * share;
  const [mx, my, mz] = [(dx - along[0] * t) * wider, (dy - along[1] * t) * wider, (dz - along[2] * t) * wider]; // prettier-ignore
  if (!leg) {
    to[0] += mx;
    to[1] += my;
    to[2] += mz;
    return;
  }
  // Legs have each other in the way, and the seat behind them.
  if (mx * x > 0) to[0] += mx;
  if (mz > 0) to[2] += mz * THIGH_TOP;
};

/**
 * Hips go by where a point is and not by its bone: a shirt, a belt and trousers lie over one
 * another there, hang on different bones, and have to move as one.
 */
const addCore = (to: Vector, body: Figure, p: Vector, share: number): void => {
  const height = p[1] / body.stature;
  const hips = ramp(height, LEGS, HIPS);
  // Nobody grows backwards: that is where the chair is.
  to[0] += p[0] * at(SIDE, height) * hips * share;
  to[2] += Math.max(0, p[2] - body.spine) * at(FRONT, height) * hips * share;
  if (hips < 1) addLimb(to, body.limbs[THIGHS[p[0] > 0 ? 0 : 1]!]!, p, (1 - hips) * share);
};

const addMove = (to: Vector, body: Figure, bone: number, p: Vector, share: number): void => {
  if (isCore(bone)) addCore(to, body, p, share);
  else if (body.limbs[bone]) addLimb(to, body.limbs[bone], p, share);
};

const bellyAt = ({ stature, spine, front }: Figure, [x, y, z]: Vector): number => {
  if (z <= spine) return 0;
  // Fullest in the middle, and gone at the hips. What is under a jacket moves less than the jacket.
  const round = Math.max(0, 1 - (x / (0.105 * stature)) ** 2);
  const deep = Math.min(1.1, ((z - spine) / (front - spine)) ** 1.5);
  return at(BELLY, y / stature) * (stature / 1.8) * round * deep;
};

/** Farthest a point can move, in metres: what the attribute's 1 stands for. */
export const HEFT = 0.12;

const byte = (v: number): number => Math.round(Math.min(1, Math.max(-1, v)) * 127);

/** Which way the skin faces round each point, as unit vectors. */
const facing = (at: Float32Array, index: ArrayLike<number>, weld: Uint32Array): Float32Array => {
  const out = new Float32Array(at.length);
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t]! * 3, index[t + 1]! * 3, index[t + 2]! * 3];
    const [ux, uy, uz] = [at[b]! - at[a]!, at[b + 1]! - at[a + 1]!, at[b + 2]! - at[a + 2]!];
    const [vx, vy, vz] = [at[c]! - at[a]!, at[c + 1]! - at[a + 1]!, at[c + 2]! - at[a + 2]!];
    for (let k = 0; k < 3; k++) {
      const w = weld[index[t + k]!]! * 3;
      out[w]! += uy * vz - uz * vy;
      out[w + 1]! += uz * vx - ux * vz;
      out[w + 2]! += ux * vy - uy * vx;
    }
  }
  for (let i = 0; i < out.length; i += 3) {
    const length = Math.sqrt(out[i]! ** 2 + out[i + 1]! ** 2 + out[i + 2]! ** 2) || 1;
    for (let k = 0; k < 3; k++) out[i + k]! /= length;
  }
  return out;
};

/** The first of the points that share a place, so that they turn together and seams stay smooth. */
const weldOf = (rest: { count: number; getX: At; getY: At; getZ: At }): Uint32Array => {
  const first = new Map<number, number>();
  const weld = new Uint32Array(rest.count);
  for (let i = 0; i < rest.count; i++) {
    // Three 16-bit numbers in one.
    const key = ((rest.getX(i) + 32768) * 65536 + rest.getY(i) + 32768) * 65536 + rest.getZ(i);
    const known = first.get(key);
    if (known === undefined) first.set(key, i);
    weld[i] = known ?? i;
  }
  return weld;
};
type At = (i: number) => number;

/**
 * Gives every level of detail, near to far, the attributes that the shader builds people with:
 *
 * - `heft`: for each point its move at girth 1, and forward for a full belly, in shares of `HEFT`
 * - `bend`: how that turns its shading, on the levels where it shows
 */
export const addBuilds = (
  levels: readonly BufferGeometry[],
  { stature, neck, units, shaded }: { stature: number; neck: readonly [number, number, number]; units: number; shaded: number }, // prettier-ignore
): void => {
  const [nearest] = levels as [BufferGeometry];
  const figure: Figure = {
    stature,
    spine: neck[2],
    front: frontOf(nearest, stature, units),
    limbs: limbsOf(nearest, units),
  };
  levels.forEach((geometry, level) => {
    const rest = geometry.getAttribute("position");
    const skin = geometry.getAttribute("skin");
    const near = level < shaded;
    const heft = new Int8Array(rest.count * 4);
    const [thin, fat] = [new Float32Array(rest.count * 3), new Float32Array(rest.count * 3)];
    for (let i = 0; i < rest.count; i++) {
      const p: Vector = [rest.getX(i) / units, rest.getY(i) / units, rest.getZ(i) / units];
      const own: Vector = [0, 0, 0];
      let belly = 0;
      // Caps, cups and phones are the same for everybody.
      if (rest.getW(i) % 32 > 15.5) {
        const [a, b] = [skin.getX(i), skin.getY(i)];
        // From afar everything follows one bone.
        const share = near ? skin.getZ(i) / 255 : 1;
        addMove(own, figure, a, p, share);
        if (share < 1) addMove(own, figure, b, p, 1 - share);
        belly = bellyAt(figure, p) * ((isCore(a) ? share : 0) + (isCore(b) ? 1 - share : 0));
      }
      for (let k = 0; k < 3; k++) {
        heft[i * 4 + k] = byte(own[k]! / HEFT);
        thin[i * 3 + k] = p[k]!;
        fat[i * 3 + k] = p[k]! + own[k]!;
      }
      heft[i * 4 + 3] = byte(belly / HEFT);
      fat[i * 3 + 2]! += belly;
    }
    geometry.setAttribute("heft", new BufferAttribute(heft, 4, true));
    if (!near) return;
    const weld = weldOf(rest);
    const index = geometry.index!.array;
    const [before, after] = [facing(thin, index, weld), facing(fat, index, weld)];
    const bend = new Int8Array(rest.count * 4);
    for (let i = 0; i < rest.count; i++)
      for (let k = 0; k < 3; k++)
        bend[i * 4 + k] = byte(after[weld[i]! * 3 + k]! - before[weld[i]! * 3 + k]!);
    geometry.setAttribute("bend", new BufferAttribute(bend, 4, true));
  });
};

/** Chances picked for builds only, so that everything else about a crowd stays as it was. */
const [SIZE, AND, SHAPE] = [50, 51, 52];

/** The same person has the same build in the same park, whoever plays. */
export const buildOf = (
  seed: number,
  i: number,
  { child, woman }: { child: boolean; woman: boolean },
): Build => {
  // Two chances added up: most are near the middle, few at either end.
  const size = between(-1, 1, (pick(seed, i, SIZE) + pick(seed, i, AND)) / 2);
  const girth = Math.max(SLIGHTEST, size * 1.6 + 0.12);
  if (child) return { girth: Math.min(1, girth) * CHILDLIKE, belly: 0 };
  // The heavier, the likelier a belly; women carry more of it on hips and thighs.
  const soft = pick(seed, i, SHAPE) * 0.7 + Math.max(0, girth) * 0.55 - 0.35;
  return { girth: Math.min(1, girth), belly: Math.min(1, Math.max(0, soft * (woman ? 0.6 : 1.1))) };
};

/** Both in one number, above the two flags for cap and shades. The shader takes it apart again. */
export const packBuild = ({ girth, belly }: Build): number =>
  Math.round(((girth + 1) / 2) * BUILD_STEPS) + Math.round(belly * BUILD_STEPS) * (BUILD_STEPS + 1);

/** Heavier people are broader all over, and take their arms and legs farther out. */
export const BROADER = 0.045;
/** On top of that, how many metres farther out hands go that are beside a wider waist. */
export const ELBOWS = 0.025;
/** Metres from the middle over which that sets in, so that clapping hands still meet. */
export const BESIDE = [0.08, 0.2] as const;
/** Metres up over which it ends again: arms in the air have no waist beside them. */
export const RAISED = [1.25, 1.45] as const;
/** Bones of the arms, without the shoulder blades, as the shader tests for them. */
export const isArm = (bone: number): boolean => bone > 19 || (bone > 6 && bone < 14 && bone !== 10);
