import { RIG_BONES } from "./rig";

/**
 * How trousers follow the legs around the hips. In the model files the cloth goes from the pelvis to
 * the thigh within a few centimetres, or lies on one and the other by turns, so that in a batting
 * stance the hip stood out like a shelf and the cloth between the legs looked torn. Here the cloth
 * first gets a clean division, pelvis above and a leg on either side below, and that is then spread
 * out the way heat spreads, so that it bends in a curve. Distances are real ones, which keeps the
 * levels of detail alike.
 */

const TROUSERS: ReadonlySet<string> = new Set(["pants", "pants_high"]);
const ABOVE: ReadonlySet<string> = new Set(["belt", "jersey"]);

/** How far a weight spreads along the cloth, in metres. */
const SPREAD = 0.09;
/** Heights in metres: below the first the knee's own weights stay, from the second on ours count. */
const [KNEE, THIGH] = [0.62, 0.72];
/** The waistband stays on the pelvis: the spreading fades out between these heights. */
const [HIP, BELT] = [1.0, 1.06];
/** Above the waistband a jersey gets its own weights back, all of them by the lowest ribs. */
const [WAIST, RIBS] = [1.06, 1.26];
/** The division runs from the crotch outward and up to the hip joints. */
const CROTCH = 0.85;
const RISE = 0.3;
/** Shorter edges count as this long, so that no place takes more than 0.8 from its neighbors. */
const SHORTEST = 0.02;
const STEP = 0.2 * SHORTEST ** 2;
const STEPS = Math.ceil(SPREAD ** 2 / 2 / STEP);

interface Skinned {
  count: number;
  position: Float32Array;
  skinIndex: Uint8Array;
  skinWeight: Float32Array;
  index: Uint16Array;
}

const ramp = (value: number, from: number, to: number): number => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** One number for each place on the cloth: along a texture seam several vertices share a place. */
const placesOf = ({ count, position }: Skinned): { place: Uint16Array; places: number } => {
  const known = new Map<string, number>();
  const place = new Uint16Array(count);
  for (let i = 0; i < count; i++) {
    const at = position.subarray(i * 3, i * 3 + 3);
    const key = Array.from(at, (v) => Math.round(v * 5000)).join();
    if (!known.has(key)) known.set(key, known.size);
    place[i] = known.get(key)!;
  }
  return { place, places: known.size };
};

/** The places whose weights change, in flat lists, as this runs while the game loads on a phone. */
interface Spots {
  place: Uint16Array;
  /** What stays of a place's own weights in one step. */
  own: Float32Array;
  /** Where each place's neighbors start in the two lists below, and where the last one's end. */
  start: Uint32Array;
  neighbor: Uint16Array;
  /** What part of the new weights comes from that neighbor. */
  share: Float32Array;
}

const spotsOf = (part: Skinned, place: Uint16Array, places: number): Spots => {
  const first = new Int32Array(places).fill(-1);
  place.forEach((p, i) => {
    if (first[p] < 0) first[p] = i;
  });
  const near = Array.from({ length: places }, () => new Set<number>());
  for (let i = 0; i < part.index.length; i += 3) {
    const corners = [0, 1, 2].map((k) => place[part.index[i + k]]);
    for (const a of corners) for (const b of corners) if (a !== b) near[a].add(b);
  }
  const at = (p: number) => part.position.subarray(first[p] * 3, first[p] * 3 + 3);
  const [spots, own, start, neighbor, share]: number[][] = [[], [], [0], [], []];
  near.forEach((others, p) => {
    const [x, y, z] = at(p);
    const free = 1 - ramp(y, HIP, BELT);
    if (y < KNEE || !free || !others.size) return;
    const pull = Array.from(others, (other) => {
      const [ox, oy, oz] = at(other);
      const apart = (x - ox) ** 2 + (y - oy) ** 2 + (z - oz) ** 2;
      return { place: other, by: 1 / Math.max(SHORTEST ** 2, apart) };
    });
    const sum = pull.reduce((all, { by }) => all + by, 0);
    const taken = (free * 4 * STEP * sum) / others.size;
    for (const { place: other, by } of pull) {
      neighbor.push(other);
      share.push((taken * by) / sum);
    }
    spots.push(p);
    own.push(1 - taken);
    start.push(neighbor.length);
  });
  return {
    place: Uint16Array.from(spots),
    own: Float32Array.from(own),
    start: Uint32Array.from(start),
    neighbor: Uint16Array.from(neighbor),
    share: Float32Array.from(share),
  };
};

/** One bone's weights by place, after all the steps. */
const spread = (weights: Float32Array<ArrayBuffer>, spots: Spots): Float32Array => {
  const { place, own, start, neighbor, share } = spots;
  let [now, next] = [weights, weights.slice()];
  for (let step = 0; step < STEPS; step++) {
    for (let s = 0; s < place.length; s++) {
      let weight = now[place[s]] * own[s];
      for (let n = start[s]; n < start[s + 1]; n++) weight += now[neighbor[n]] * share[n];
      next[place[s]] = weight;
    }
    [now, next] = [next, now];
  }
  return now;
};

const bone = (name: string) => RIG_BONES.indexOf(name);
const PELVIS = bone("pelvis");
const LEGS = [
  { hip: bone("hip_l"), thigh: bone("thigh_l") },
  { hip: bone("hip_r"), thigh: bone("thigh_r") },
] as const;
const OURS: ReadonlySet<number> = new Set([
  PELVIS,
  bone("spine_01"),
  ...LEGS.flatMap((leg) => [leg.hip, leg.thigh]),
]);

const TRUNK: ReadonlySet<number> = new Set([...OURS, bone("spine_02"), bone("spine_03")]);
/** Cloth with this much of its weight on an arm is sleeve. */
const SLEEVE = 0.3;

/** Gives a vertex these bones. It holds four: the largest ones, made whole again. */
const settle = (part: Skinned, i: number, carried: ReadonlyMap<number, number>): void => {
  const kept = [...carried].sort((a, b) => b[1] - a[1]).slice(0, 4);
  const sum = kept.reduce((all, [, weight]) => all + weight, 0);
  if (!sum) return;
  for (let k = 0; k < 4; k++) {
    const [index, weight] = kept[k] ?? [PELVIS, 0];
    part.skinIndex[i * 4 + k] = index;
    part.skinWeight[i * 4 + k] = weight / sum;
  }
};

/** Holds the bottom of a jersey, and the belt, to the pelvis like the waistband they lie against. */
const holdWaist = <T extends Skinned>(part: T): T => {
  const held = { ...part, skinIndex: part.skinIndex.slice(), skinWeight: part.skinWeight.slice() };
  for (let i = 0; i < part.count; i++) {
    // The ends of the sleeves hang as low as the ribs, and belong to the arms.
    let arm = 0;
    for (let k = i * 4; k < i * 4 + 4; k++)
      if (!TRUNK.has(part.skinIndex[k])) arm += part.skinWeight[k];
    const hold = (1 - ramp(part.position[i * 3 + 1], WAIST, RIBS)) * (1 - ramp(arm, 0, SLEEVE));
    if (!hold) continue;
    const free = 1 - hold;
    const carried = new Map([[PELVIS, hold]]);
    for (let k = i * 4; k < i * 4 + 4; k++)
      carried.set(
        part.skinIndex[k],
        (carried.get(part.skinIndex[k]) ?? 0) + free * part.skinWeight[k],
      );
    settle(held, i, carried);
  }
  return held;
};

/** The part with its weights set right around the hips; heads, hands and the like stay as they are. */
export const easeHips = <T extends Skinned>(name: string, part: T): T => {
  if (ABOVE.has(name)) return holdWaist(part);
  if (!TROUSERS.has(name)) return part;
  const { place, places } = placesOf(part);
  const spots = spotsOf(part, place, places);
  // How much of each place goes with the left leg, and with the right one; the rest is the pelvis's.
  const legs = [1, -1].map((side) => {
    const share = new Float32Array(places);
    for (let i = 0; i < part.count; i++) {
      const [x, y] = part.position.subarray(i * 3);
      share[place[i]] = Math.sign(x) === side && y < CROTCH + RISE * Math.abs(x) ? 1 : 0;
    }
    return spread(share, spots);
  });

  const eased = { ...part, skinIndex: part.skinIndex.slice(), skinWeight: part.skinWeight.slice() };
  for (let i = 0; i < part.count; i++) {
    const mix = ramp(part.position[i * 3 + 1], KNEE, THIGH);
    if (!mix) continue;
    const carried = new Map<number, number>();
    const carry = (index: number, weight: number) =>
      carried.set(index, (carried.get(index) ?? 0) + weight);
    let ours = 0;
    for (let k = i * 4; k < i * 4 + 4; k++) {
      const [index, weight] = [part.skinIndex[k], part.skinWeight[k]];
      if (OURS.has(index)) ours += weight * mix;
      carry(index, OURS.has(index) ? weight * (1 - mix) : weight);
    }
    const [left, right] = legs.map((share) => share[place[i]]);
    const pelvis = 1 - left - right;
    // The hip bone turns half as far as the thigh, so it takes the places in between.
    carry(PELVIS, ours * pelvis ** 2);
    [left, right].forEach((share, side) => {
      carry(LEGS[side].hip, ours * 2 * pelvis * share);
      carry(LEGS[side].thigh, ours * share * (left + right));
    });
    settle(eased, i, carried);
  }
  return eased;
};
