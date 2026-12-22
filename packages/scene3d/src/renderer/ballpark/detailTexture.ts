import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  RGBAFormat,
  UnsignedByteType,
} from "three";

import { pick } from "./variety";

/** Smooth noise that tiles every `period` cells. */
const lattice = (seed: number, x: number, y: number, period: number): number => {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const at = (i: number, j: number): number =>
    pick(seed, (i % period) + (j % period) * period, period);
  const top = at(xi, yi) + (at(xi + 1, yi) - at(xi, yi)) * sx;
  const low = at(xi, yi + 1) + (at(xi + 1, yi + 1) - at(xi, yi + 1)) * sx;
  return top + (low - top) * sy;
};

const layered = (seed: number, u: number, v: number, period: number, octaves: number): number => {
  let sum = 0;
  let size = 0.5;
  let cells = period;
  for (let i = 0; i < octaves; i++) {
    sum += lattice(seed + i, u * cells, v * cells, cells) * size;
    size *= 0.5;
    cells *= 2;
  }
  return sum / (1 - size * 2);
};

/** Thousands of short strokes, brighter toward the tip, wrapped at the edges. */
const drawBlades = (size: number, seed: number): Float32Array => {
  const field = new Float32Array(size * size).fill(0.22);
  const count = (size * size) / 9;
  for (let i = 0; i < count; i++) {
    const x = pick(seed, i, 0) * size;
    const y = pick(seed, i, 1) * size;
    const lean = (pick(seed, i, 2) - 0.5) * 2.6 + Math.PI / 2;
    const length = (0.012 + pick(seed, i, 3) * 0.018) * size;
    const shade = 0.35 + pick(seed, i, 4) * 0.65;
    for (let k = 0; k < length; k++) {
      const px = (Math.floor(x + Math.cos(lean) * k) + size) % size;
      const py = (Math.floor(y + Math.sin(lean) * k) + size) % size;
      field[py * size + px] = shade * (0.55 + (0.45 * k) / length);
    }
  }
  return field;
};

/**
 * One tiling texture shared by every surface: red is grass blades, green is dirt grain and
 * pebbles, blue is broad cloudy variation, alpha is fine concrete speckle.
 */
export const createDetailTexture = (size: number): DataTexture => {
  const data = new Uint8Array(size * size * 4);
  const blades = drawBlades(size, 11);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const i = y * size + x;
      const grain = pick(23, i);
      const clumps = layered(31, u, v, 16, 3);
      const pebble = pick(29, i) > 0.992 ? 0.35 : 0;
      data[i * 4] = Math.round(255 * Math.min(1, blades[i] as number));
      data[i * 4 + 1] = Math.round(
        255 * Math.min(1, Math.max(0, clumps * 0.62 + grain * 0.38 + pebble)),
      );
      data[i * 4 + 2] = Math.round(255 * layered(47, u, v, 4, 4));
      data[i * 4 + 3] = Math.round(255 * (layered(61, u, v, 8, 3) * 0.6 + pick(67, i) * 0.4));
    }
  }
  const texture = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
};
