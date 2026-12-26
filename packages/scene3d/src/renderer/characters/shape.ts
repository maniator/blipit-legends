import type { PartGeometry } from "./assets";
import {
  ballplayerOffsets,
  bellyOffsets,
  frameOf,
  girthOf,
  girthOffsets,
  legOffsets,
  waistOf,
  waistOffsets,
} from "./frame";

/** Vertices that share a position, so shading stays smooth across texture seams. */
const welds = new WeakMap<PartGeometry, Uint32Array>();

const weldOf = (part: PartGeometry): Uint32Array => {
  const known = welds.get(part);
  if (known) return known;
  const seen = new Map<string, number>();
  const weld = new Uint32Array(part.count);
  for (let i = 0; i < part.count; i++) {
    const [x, y, z] = part.position.subarray(i * 3, i * 3 + 3);
    const key = `${Math.round(x * 1e4)},${Math.round(y * 1e4)},${Math.round(z * 1e4)}`;
    const first = seen.get(key);
    if (first === undefined) seen.set(key, i);
    weld[i] = first ?? i;
  }
  welds.set(part, weld);
  return weld;
};

const faceted = (position: Float32Array, index: Uint16Array, weld: Uint32Array): Float32Array => {
  const sum = new Float32Array(position.length);
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t] * 3;
    const b = index[t + 1] * 3;
    const c = index[t + 2] * 3;
    const ux = position[b] - position[a];
    const uy = position[b + 1] - position[a + 1];
    const uz = position[b + 2] - position[a + 2];
    const vx = position[c] - position[a];
    const vy = position[c + 1] - position[a + 1];
    const vz = position[c + 2] - position[a + 2];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    for (const corner of [index[t], index[t + 1], index[t + 2]]) {
      const w = weld[corner] * 3;
      sum[w] += n[0];
      sum[w + 1] += n[1];
      sum[w + 2] += n[2];
    }
  }
  const out = new Float32Array(position.length);
  for (let i = 0; i < weld.length; i++) {
    const w = weld[i] * 3;
    const length = Math.hypot(sum[w], sum[w + 1], sum[w + 2]) || 1;
    for (let k = 0; k < 3; k++) out[i * 3 + k] = sum[w + k] / length;
  }
  return out;
};

/** Applies a person's build and face to a part. */
export const applyShapes = (
  part: PartGeometry,
  amounts: Readonly<Record<string, number>>,
): Pick<PartGeometry, "position" | "normal"> => {
  const active = [...part.shapes]
    .filter(([name]) => (amounts[name] ?? 0) !== 0)
    .map(([name, offsets]) => [amounts[name], offsets] as const);
  const frame = [
    [frameOf(amounts), ballplayerOffsets(part)],
    [1, legOffsets(part)],
    [waistOf(amounts), waistOffsets(part)],
    [girthOf(amounts), girthOffsets(part)],
    [amounts.heavy ?? 0, bellyOffsets(part)],
  ] as const;
  // Bats, hats and the like are the same on everybody.
  if (!active.length && frame.every(([, offsets]) => offsets.every((v) => v === 0))) return part;
  const position = part.position.slice();
  for (const [amount, offsets] of [...active, ...frame]) {
    for (let i = 0; i < position.length; i++) position[i] += offsets[i] * amount;
  }
  // The stored normals come from the full-resolution model, so only add what the shape changed.
  const weld = weldOf(part);
  const before = faceted(part.position, part.index, weld);
  const after = faceted(position, part.index, weld);
  const normal = part.normal.slice();
  for (let i = 0; i < normal.length; i += 3) {
    const x = normal[i] + after[i] - before[i];
    const y = normal[i + 1] + after[i + 1] - before[i + 1];
    const z = normal[i + 2] + after[i + 2] - before[i + 2];
    const length = Math.hypot(x, y, z) || 1;
    normal[i] = x / length;
    normal[i + 1] = y / length;
    normal[i + 2] = z / length;
  }
  return { position, normal };
};
