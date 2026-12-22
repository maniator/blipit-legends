import REST from "@feat/broadcast/motion/skeletonRest.json";

import type { PartGeometry } from "./assets";
import { RIG_BONES } from "./rig";

/**
 * A batting glove is painted on the bare hand, whose model ends in a ragged line at the wrist. This
 * lays a cuff over that line: a band around the wrist with a straight edge and some thickness.
 */

const WRIST = REST.bones.hand_l.position;
const AHEAD = REST.hands.hand_l.direction;
const PALM = REST.hands.hand_l.palm;
const ACROSS = [
  AHEAD[1] * PALM[2] - AHEAD[2] * PALM[1],
  AHEAD[2] * PALM[0] - AHEAD[0] * PALM[2],
  AHEAD[0] * PALM[1] - AHEAD[1] * PALM[0],
];
const SECTORS = 20;
/** Metres past the wrist joint, where the hand is measured: at its end, and where the cuff ends. */
const MEASURED = [
  [-0.013, 0.002],
  [0.004, 0.02],
] as const;
/** Rows of the band: metres past the wrist joint, share of the second outline, metres off the skin. */
const ROWS = [
  [-0.02, 0, -0.001],
  [-0.02, 0, 0.0055],
  [-0.004, 0.2, 0.0038],
  [0.0085, 0.8, 0.0034],
  [0.0105, 0.95, -0.004],
] as const;

/** Metres around a spot of the cuff from which bones pull on it. */
const BLEND = 0.015;
/** Metres from the wrist joint within which all of that skin is. */
const NEARBY = 0.06;
/** How much wider than the wrist the cuff may get toward the hand. */
const WIDEST = 1.1;
const FINGER = /^(thumb|index|middle|ring|pinky|fingers)/;

const cuffs = new WeakMap<PartGeometry, PartGeometry>();

/** How far the hand reaches from the arm's line in each direction, in the rest pose. */
const outline = (points: readonly number[][], [from, to]: readonly [number, number]): number[] => {
  const reach = new Array<number>(SECTORS).fill(0);
  for (const [ahead, x, y] of points) {
    if (ahead < from || ahead > to) continue;
    const sector = Math.round(((Math.atan2(y, x) / (2 * Math.PI) + 1) % 1) * SECTORS) % SECTORS;
    reach[sector] = Math.max(reach[sector], Math.hypot(x, y));
  }
  const near = (i: number, by: number) => reach[(i + by + SECTORS) % SECTORS];
  // A coarse hand has no point in some directions: those go by their neighbors.
  const filled = reach.map((own, i) => {
    if (own) return own;
    for (let by = 1; by < SECTORS; by++) {
      const beside = [near(i, by), near(i, -by)].filter(Boolean);
      if (beside.length) return beside.reduce((a, b) => a + b, 0) / beside.length;
    }
    return 0.03;
  });
  return filled.map((own, i) => {
    const [a, b] = [filled[(i + 1) % SECTORS], filled[(i + SECTORS - 1) % SECTORS]];
    return Math.max(own, (own * 2 + a + b) / 4);
  });
};

/** A left hand with the cuff of a batting glove around its wrist. */
export const withCuff = (hand: PartGeometry): PartGeometry => {
  const known = cuffs.get(hand);
  if (known) return known;
  const { count, position } = hand;
  const seen = Array.from({ length: count }, (_, i) => {
    const from = WRIST.map((w, k) => position[i * 3 + k] - w);
    const along = (axis: readonly number[]) => from.reduce((n, d, k) => n + d * axis[k], 0);
    return [along(AHEAD), along(ACROSS), along(PALM)];
  });
  // A band around the wrist stays where it is when the thumb or a finger moves.
  const moving = seen.map((_, i) =>
    [0, 1, 2, 3].some(
      (k) => hand.skinWeight[i * 4 + k] > 0 && FINGER.test(RIG_BONES[hand.skinIndex[i * 4 + k]]),
    ),
  );
  const wrist = seen.filter(([ahead], i) => ahead < MEASURED[1][1] && !moving[i]);
  const middle = [1, 2].map((k) => {
    const values = wrist.map((p) => p[k]);
    return (Math.max(...values) + Math.min(...values)) / 2;
  });
  const around = seen.flatMap(([ahead], i) => (Math.abs(ahead) < NEARBY && !moving[i] ? [i] : []));
  const centred = wrist.map(([ahead, x, y]) => [ahead, x - middle[0], y - middle[1]]);
  const [end, far] = MEASURED.map((range) => outline(centred, range));
  // It fits the wrist: the ball of the thumb comes out from under it.
  far.forEach((reach, s) => (far[s] = Math.min(reach, end[s] * WIDEST)));
  /** The skin's own grain would be stretched over it, so it is all painted like the back of the wrist. */
  const back = seen.reduce((best, p, i) => {
    const off = ([ahead, x, y]: number[]) =>
      Math.hypot(ahead, x - middle[0]) + (y > middle[1] ? 1 : 0);
    return !moving[i] && off(p) < off(seen[best]) ? i : best;
  }, 0);

  const extra = ROWS.length * SECTORS;
  const grow = <T extends Float32Array | Uint8Array | Uint16Array>(from: T, size: number): T => {
    const out = new (from.constructor as new (n: number) => T)((count + extra) * size);
    out.set(from);
    return out;
  };
  const out: PartGeometry = {
    ...hand,
    count: count + extra,
    position: grow(hand.position, 3),
    normal: grow(hand.normal, 3),
    uv: grow(hand.uv, 2),
    skinIndex: grow(hand.skinIndex, 4),
    skinWeight: grow(hand.skinWeight, 4),
    zone: grow(hand.zone, 1),
    shapes: new Map([...hand.shapes].map(([name, moves]) => [name, grow(moves, 3)])),
  };
  ROWS.forEach(([ahead, share, off], row) => {
    for (let s = 0; s < SECTORS; s++) {
      const i = count + row * SECTORS + s;
      const angle = (s / SECTORS) * 2 * Math.PI;
      const [x, y] = [Math.cos(angle), Math.sin(angle)];
      const wide = end[s] + (far[s] - end[s]) * share + off;
      const at = [ahead, middle[0] + x * wide, middle[1] + y * wide];
      let nearest = 0;
      let least = Infinity;
      const shares = new Map<number, number>();
      for (const n of around) {
        const p = seen[n];
        const apart = Math.hypot(p[0] - at[0], p[1] - at[1], p[2] - at[2]);
        if (apart < least) [least, nearest] = [apart, n];
        const says = Math.exp(-((apart / BLEND) ** 2));
        for (let k = n * 4; k < n * 4 + 4; k++)
          shares.set(
            hand.skinIndex[k],
            (shares.get(hand.skinIndex[k]) ?? 0) + says * hand.skinWeight[k],
          );
      }
      for (let k = 0; k < 3; k++) {
        out.position[i * 3 + k] = WRIST[k] + AHEAD[k] * at[0] + ACROSS[k] * at[1] + PALM[k] * at[2];
        out.normal[i * 3 + k] = ACROSS[k] * x + PALM[k] * y;
      }
      // It swells and is lit like the piece of hand it lies on.
      const copy = (to: Float32Array | Uint8Array | Uint16Array, size: number) =>
        to.copyWithin(i * size, nearest * size, (nearest + 1) * size);
      out.uv.copyWithin(i * 2, back * 2, back * 2 + 2);
      // Bones pull on it as on the skin all around, or its edge would tear at a bent wrist.
      const pulls = [...shares].sort((a, b) => b[1] - a[1]).slice(0, 4);
      const all = pulls.reduce((sum, [, pull]) => sum + pull, 0);
      const full = hand.skinWeight instanceof Float32Array ? 1 : 255;
      for (let k = 0; k < 4; k++) {
        const [bone, pull] = pulls[k] ?? [0, 0];
        out.skinIndex[i * 4 + k] = bone;
        out.skinWeight[i * 4 + k] = (pull / all) * full;
      }
      copy(out.zone, 1);
      out.shapes.forEach((moves) => copy(moves, 3));
    }
  });
  const faces: number[] = [];
  for (let row = 0; row < ROWS.length - 1; row++)
    for (let s = 0; s < SECTORS; s++) {
      const [a, b] = [s, (s + 1) % SECTORS].map((n) => count + row * SECTORS + n);
      faces.push(a, a + SECTORS, b, b, a + SECTORS, b + SECTORS);
    }
  out.index = new (hand.index.constructor as Uint16ArrayConstructor)(
    hand.index.length + faces.length,
  );
  out.index.set(hand.index);
  out.index.set(faces, hand.index.length);
  cuffs.set(hand, out);
  return out;
};
