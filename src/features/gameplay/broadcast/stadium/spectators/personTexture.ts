import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  MathUtils,
  SRGBColorSpace,
} from "three";

import { type FanStyle, Joint, Tint } from "./fan";

const { clamp, smoothstep } = MathUtils;
const tile = (x: number) => clamp(x, 0.035, 0.965);

/** One shared atlas, with a neutral swatch for lettering, trim and props.
 * Coordinates are computed on the seated bind pose so the grain follows
 * each joint. Keep the back of the head clear of the face detail. */
export function fanUV(
  style: FanStyle,
  p: readonly [number, number, number],
  joint: number,
  tint: number,
) {
  const [x, y, z] = p;
  if (tint === Tint.Skin && joint === Joint.Head) {
    const front = smoothstep(z, 0.013, 0.06);
    return [0.5 * tile(0.5 + x / 0.22), 0.5 * tile(1 - front + (front * (y - 1.05)) / 0.28)];
  }
  if (tint === Tint.Shirt) {
    const torso = joint === Joint.Body;
    const u = torso ? 0.5 + x / 0.43 : 0.5 + (Math.abs(x) - 0.21) / 0.17;
    return [
      (style.shirt === "jersey" && torso ? 0.75 : 0.5) + 0.25 * tile(u),
      0.5 * tile((y - 0.45) / 0.64),
    ];
  }
  if (tint === Tint.Pants) {
    const upper = joint === Joint.LeftThigh || joint === Joint.RightThigh;
    return [0.25 * tile(0.5 + (Math.abs(x) - 0.11) / 0.22), 0.5 + 0.5 * tile(upper ? z + 0.5 : y)];
  }
  if (tint === Tint.Hair)
    return [0.25 + 0.25 * tile(0.5 + x / 0.26), 0.5 + 0.5 * tile((y - 0.95) / 0.39)];
  if (tint === Tint.Skin)
    return [0.5 + 0.25 * tile(0.5 + (Math.abs(x) - 0.17) / 0.27), 0.5 + 0.5 * tile(y)];
  return [0.875, 0.75];
}

function cheek(x: number, y: number, grain: number) {
  const shade = (x0: number, y0: number, w: number, h: number) =>
    Math.exp(-(((x - x0) / w) ** 2 + ((y - y0) / h) ** 2));
  const eye = shade(32, 173, 21, 11);
  const mouth = shade(0, 111, 24, 8);
  const under = shade(0, 130, 14, 5);
  const flush = shade(49, 144, 24, 16) + 0.32 * shade(0, 136, 15, 14);
  const crease = shade(18 + 0.42 * (132 - y), 124, 4, 13);
  const base = 249 + grain - 69 * eye - 47 * under - 19 * crease - 23 * mouth;
  return [
    base,
    base - 33 * flush - 47 * mouth - 10 * eye,
    base - 31 * flush - 32 * mouth - 9 * eye,
  ];
}

function cloth(u: number, v: number, grain: number, jersey: boolean) {
  const side = Math.abs(2 * u - 1);
  const gather = Math.exp(-((v - 0.34) ** 2) / 0.055);
  const seam = jersey ? ((u * 12 + 0.09 * Math.sin(v * 8)) % 1 < 0.19 ? 28 : 0) : 0;
  const crease = 0.5 + 0.5 * Math.sin(v * 68 + 5 * Math.cos(u * 5) + 3 * Math.sin(v * 8 + u));
  const fold = (12 + 49 * gather) * (0.16 + 0.84 * side) * crease ** 3;
  return 249 - fold - 17 * side ** 3 - seam + grain;
}

/** Deterministic albedo for skin, cotton and pinstriped jerseys, diagonal
 * denim twill, and individual locks of hair. No baked directional light. */
export function createFanTexture() {
  const size = 256;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const n = Math.imul(i + 743, 0x9e3779b1);
      const grain = (Math.imul(n ^ (n >>> 16), 0x45d9f3b) >>> 28) - 7;
      const u = (x % 64) / 64,
        v = (y % 128) / 128;
      let tone = 255;
      if (y < 128 && x < 128) {
        const [r, g, b] = cheek(Math.abs(x / 128 - 0.5) * 220, 50 + v * 280, grain * 0.69);
        data[i] = Math.min(255, r);
        data[i + 1] = Math.min(255, g);
        data[i + 2] = Math.min(255, b);
      } else {
        if (y < 128) tone = cloth(u, v, grain, x >= 192);
        else if (x < 64)
          tone = 234 + grain + 9 * Math.cos((x + y) * 2.15) - 19 * Math.abs(2 * u - 1) ** 4;
        else if (x < 128)
          tone =
            226 +
            grain +
            18 * Math.cos(u * 92 + 3 * Math.sin(v * 9 + u * 4)) +
            10 * Math.sin(u * 171 + v);
        else if (x < 192) tone = 248 + grain * 0.6;
        data[i] = data[i + 1] = data[i + 2] = Math.min(255, tone);
      }
      data[i + 3] = 255;
    }
  const map = new DataTexture(data, size, size);
  map.colorSpace = SRGBColorSpace;
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}
