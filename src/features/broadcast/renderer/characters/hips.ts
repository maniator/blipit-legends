/**
 * How trousers follow the legs around the hips. In the model files the cloth goes from the pelvis to
 * the thigh within a few centimetres, so that in a batting stance the hip stood out like a shelf and
 * the thigh stuck up over the belt. Here those weights are spread out over the cloth, the way heat
 * spreads, so that it bends in a curve. Distances are real ones, which keeps the levels of detail
 * alike.
 */

const TROUSERS: ReadonlySet<string> = new Set(["pants", "pants_high"]);

/** How far a weight spreads along the cloth, in metres. */
const SPREAD = 0.09;
/** Heights in metres: nothing moves at the knee, everything between, nothing at the belt. */
const [KNEE, THIGH, HIP, BELT] = [0.62, 0.72, 1.0, 1.06];
/** Shorter edges count as this long, in metres, which allows steps of the length below. */
const SHORTEST = 0.02;
const STEP = 0.2 * SHORTEST ** 2;
const STEPS = Math.ceil(SPREAD ** 2 / 2 / STEP);
/** The most a point takes from its neighbors in one step. */
const MOST = 0.9;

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
    const free = ramp(y, KNEE, THIGH) * (1 - ramp(y, HIP, BELT));
    if (!free || !others.size) return;
    const pull = Array.from(others, (other) => {
      const [ox, oy, oz] = at(other);
      const apart = (x - ox) ** 2 + (y - oy) ** 2 + (z - oz) ** 2;
      return { place: other, by: 1 / Math.max(SHORTEST ** 2, apart) };
    });
    const sum = pull.reduce((all, { by }) => all + by, 0);
    const taken = Math.min(MOST, (free * 4 * STEP * sum) / others.size);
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

/** The part with its weights spread out around the hips; anything but trousers stays as it is. */
export const easeHips = <T extends Skinned>(name: string, part: T): T => {
  if (!TROUSERS.has(name)) return part;
  const { place, places } = placesOf(part);
  const spots = spotsOf(part, place, places);
  const bones = [...new Set(part.skinIndex)];
  const weights = bones.map((bone) => {
    const now = new Float32Array(places);
    for (let i = 0; i < part.count; i++) {
      let weight = 0;
      for (let k = i * 4; k < i * 4 + 4; k++)
        if (part.skinIndex[k] === bone) weight += part.skinWeight[k];
      now[place[i]] = weight;
    }
    return spread(now, spots);
  });

  const skinIndex = part.skinIndex.slice();
  const skinWeight = part.skinWeight.slice();
  const changed = new Set(spots.place);
  for (let i = 0; i < part.count; i++) {
    if (!changed.has(place[i])) continue;
    // A vertex holds four bones: the largest ones, made whole again.
    const kept = bones
      .map((bone, b) => ({ bone, weight: weights[b][place[i]] }))
      .sort((a, b) => b.weight - a.weight)
      .slice(0, 4);
    const sum = kept.reduce((all, { weight }) => all + weight, 0);
    if (!sum) continue;
    kept.forEach(({ bone, weight }, k) => {
      skinIndex[i * 4 + k] = bone;
      skinWeight[i * 4 + k] = weight / sum;
    });
  }
  return { ...part, skinIndex, skinWeight };
};
