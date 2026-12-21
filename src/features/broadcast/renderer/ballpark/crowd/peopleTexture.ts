import { DataTexture, FloatType, NearestFilter, RGBAFormat } from "three";

import { pick } from "../variety";
import type { Person } from "./people";

const PER_ROW = 256;
const TEXELS = 5;

/** Everything about each person that never changes, read by the vertex shader. */
export const createPeopleTexture = (people: readonly Person[], seed: number): DataTexture => {
  const rows = Math.max(1, Math.ceil(people.length / PER_ROW));
  const data = new Float32Array(PER_ROW * TEXELS * rows * 4);
  people.forEach((p, i) => {
    const { seat, colors } = p;
    data.set(
      [
        seat.x, seat.y, seat.z, seat.yaw,
        colors.shirt.getHex(), colors.trim.getHex(), colors.trousers.getHex(), colors.skin.getHex(),
        p.pattern + (p.loyal ? 10 * ((p.supports ?? 0) + 1) : 0), p.sleeve, p.trousers, p.hair,
        p.scale, p.headWidth, p.headLength, p.bag,
        Math.round(p.beard * 100) + 0.02 + pick(seed, i, 90) * 0.96,
        (p.cap ? 1 : 0) + (p.shades ? 2 : 0),
        colors.hair.getHex(),
        colors.cap.getHex(),
      ],
      i * TEXELS * 4,
    ); // prettier-ignore
  });
  const texture = new DataTexture(data, PER_ROW * TEXELS, rows, RGBAFormat, FloatType);
  texture.minFilter = NearestFilter;
  texture.magFilter = NearestFilter;
  texture.needsUpdate = true;
  return texture;
};
