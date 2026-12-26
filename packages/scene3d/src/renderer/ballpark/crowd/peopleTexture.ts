import { DataTexture, FloatType, NearestFilter, RGBAFormat } from "three";

import { pick } from "../variety";
import { packBuild } from "./builds";
import type { Person } from "./people";

const PER_ROW = 256;
const TEXELS = 3;

/** Everything about each person that never changes, read by the vertex shader. */
export const createPeopleTexture = (people: readonly Person[], seed: number): DataTexture => {
  const rows = Math.max(1, Math.ceil(people.length / PER_ROW));
  const data = new Float32Array(PER_ROW * TEXELS * rows * 4);
  people.forEach((p, i) => {
    const { seat, colors } = p;
    // Units identify the garment, tens the club and hundreds the roster slot (zero means none).
    const wear =
      100 * ((p.player ?? -1) + 1) + p.pattern + (p.loyal ? 10 * ((p.supports ?? 0) + 1) : 0);
    data.set(
      [
        seat.x, seat.y, seat.z, seat.yaw,
        colors.shirt.getHex(), colors.trim.getHex(), colors.cap.getHex(), (p.cap ? 1 : 0) + (p.shades ? 2 : 0) + 4 * packBuild(p.build),
        wear, pick(seed, i, 90), p.scale, p.headWidth,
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
