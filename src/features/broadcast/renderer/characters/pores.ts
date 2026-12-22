import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from "three";

const SIZE = 128;

/** A repeatable 0–1 value for a grid point. */
const hash = (x: number, y: number): number => {
  const n = Math.imul(x * 374761393 + y * 668265263, 1274126177);
  return (((n ^ (n >>> 13)) >>> 0) % 65536) / 65536;
};
const wrap = (value: number, size: number): number => ((value % size) + size) % size;

/** Depth of the nearest pore: little pits, scattered one to a cell, some deeper than others. */
const pit = (x: number, y: number, cells: number): number => {
  const [u, v] = [(x / SIZE) * cells, (y / SIZE) * cells];
  let deepest = 0;
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      const [cx, cy] = [Math.floor(u) + i, Math.floor(v) + j];
      const [kx, ky] = [wrap(cx, cells), wrap(cy, cells)];
      const far = Math.hypot(cx + hash(kx, ky) - u, cy + hash(kx + 71, ky + 13) - v);
      const depth = 0.35 + 0.65 * hash(kx + 7, ky + 131);
      deepest = Math.max(deepest, depth * Math.max(0, 1 - far / 0.55) ** 1.5);
    }
  return deepest;
};
/** Soft blotches that repeat with the tile. */
const blotch = (x: number, y: number, cells: number): number => {
  const [u, v] = [(x / SIZE) * cells, (y / SIZE) * cells];
  const [i, j] = [Math.floor(u), Math.floor(v)];
  const ease = (t: number) => t * t * (3 - 2 * t);
  const [s, t] = [ease(u - i), ease(v - j)];
  const at = (a: number, b: number) => hash(wrap(a, cells) + 401, wrap(b, cells) + 97);
  const top = at(i, j) * (1 - s) + at(i + 1, j) * s;
  return top * (1 - t) + (at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s) * t;
};

/**
 * Fine skin that no photo of a whole head can hold: slope in red and green, depth of the pores in
 * blue, blotches in alpha. Drawn here so that nothing has to be downloaded.
 */
export const createPores = (): DataTexture => {
  const height = new Float32Array(SIZE * SIZE);
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) height[y * SIZE + x] = -pit(x, y, 18) + 0.35 * blotch(x, y, 32);
  const data = new Uint8Array(SIZE * SIZE * 4);
  const read = (x: number, y: number) => height[wrap(y, SIZE) * SIZE + wrap(x, SIZE)];
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const i = (y * SIZE + x) * 4;
      data[i] = 127.5 + 110 * (read(x - 1, y) - read(x + 1, y));
      data[i + 1] = 127.5 + 110 * (read(x, y - 1) - read(x, y + 1));
      data[i + 2] = 255 * pit(x, y, 18);
      data[i + 3] = 255 * (0.6 * blotch(x, y, 5) + 0.4 * blotch(x, y, 11));
    }
  const texture = new DataTexture(data, SIZE, SIZE);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
};
