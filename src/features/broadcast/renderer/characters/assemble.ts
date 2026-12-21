import { BufferAttribute, BufferGeometry, Color } from "three";

import type { PartGeometry, PartSet } from "./assets";
import { DECAL_TILES } from "./decals";
import type { Outfit, Paint, Piece } from "./outfit";
import { MIRRORED_BONES, ZONES } from "./rig";
import { applyShapes } from "./shape";
import { goesUnder, HatLining, HATS, tuckUnder } from "./tuck";

const TILES = Object.values(DECAL_TILES);
const TILE = Object.fromEntries(Object.keys(DECAL_TILES).map((name, i) => [name, i]));
/** The front panel of the cap, in the bind pose. */
const CAP_FRONT = 1.806;

/** Which lettering tile a vertex belongs to, and where it falls on it (−0.5 … 0.5). */
export const decalAt = (part: string, x: number, y: number, z: number): number[] => {
  const name =
    part === "jersey" ? (z > 0 ? "chest" : "back") : part === "cap" && z > 0.06 ? "cap" : null;
  if (!name) return [9, 9, 0];
  const { covers } = DECAL_TILES[name];
  const middle = name === "cap" ? CAP_FRONT : covers[1];
  return [(x - covers[0]) / covers[2], (y - middle) / covers[3], TILE[name]];
};

/** Skin sits this much deeper under a hat than hair does, so it never shows through. */
const UNDER_HAIR = 0.004;

const FALLBACK: Paint = { base: 0x888888, trim: 0x888888 };

/** Merges the chosen parts into one skinned geometry with the wearer's shape and colors. */
export const assemble = (
  parts: PartSet,
  pieces: readonly Piece[],
  outfit: Outfit,
  shapes: Readonly<Record<string, number>>,
  lettering: boolean,
  hat: { lining: HatLining; gap: number } | null = null,
): BufferGeometry => {
  const chosen = pieces.flatMap((piece) => {
    const part = parts.get(piece.part);
    return part ? [{ piece, part }] : [];
  });
  const vertices = chosen.reduce((n, c) => n + c.part.count, 0);
  const corners = chosen.reduce((n, c) => n + c.part.index.length, 0);
  const position = new Float32Array(vertices * 3);
  const normal = new Float32Array(vertices * 3);
  const uv = new Float32Array(vertices * 2);
  const skinIndex = new Uint8Array(vertices * 4);
  const skinWeight = new Float32Array(vertices * 4);
  const color = new Float32Array(vertices * 3);
  const trim = new Float32Array(vertices * 4);
  const decal = lettering ? new Float32Array(vertices * 3) : null;
  const index = vertices > 65535 ? new Uint32Array(corners) : new Uint16Array(corners);

  const paints = ZONES.map((zone) => {
    const paint = outfit.paints[zone] ?? FALLBACK;
    const base = new Color(paint.base);
    const second = new Color(paint.trim);
    return { base, second, extra: lettering ? (paint.metal ?? 0) : (paint.rough ?? 0.6) };
  });

  let v = 0;
  let f = 0;
  for (const { piece, part } of chosen) {
    const shaped = applyShapes(part, shapes);
    const flip = piece.mirrored ? -1 : 1;
    position.set(
      hat && goesUnder(piece.part)
        ? tuckUnder(
            shaped.position,
            hat.lining,
            hat.gap + (piece.part === "head" ? UNDER_HAIR : 0),
            piece.part === "head",
          )
        : shaped.position,
      v * 3,
    );
    normal.set(shaped.normal, v * 3);
    uv.set(part.uv, v * 2);
    skinWeight.set(part.skinWeight, v * 4);
    for (let i = 0; i < part.count; i++) {
      const at = (v + i) * 3;
      position[at] *= flip;
      normal[at] *= flip;
      for (let k = 0; k < 4; k++) {
        const bone = part.skinIndex[i * 4 + k];
        skinIndex[(v + i) * 4 + k] = flip < 0 ? MIRRORED_BONES[bone] : bone;
      }
      const { base, second, extra } = paints[part.zone[i]];
      base.toArray(color, at);
      second.toArray(trim, (v + i) * 4);
      trim[(v + i) * 4 + 3] = extra;
      // Lettering is placed on the unshaped body, so it stretches with a bigger chest.
      decal?.set(decalAt(piece.part, ...triple(part, i)), at);
    }
    for (let t = 0; t < part.index.length; t += 3) {
      index[f + t] = v + part.index[t];
      index[f + t + 1] = v + part.index[t + (flip < 0 ? 2 : 1)];
      index[f + t + 2] = v + part.index[t + (flip < 0 ? 1 : 2)];
    }
    v += part.count;
    f += part.index.length;
  }

  const geometry = new BufferGeometry();
  geometry.setIndex(new BufferAttribute(index, 1));
  geometry.setAttribute("position", new BufferAttribute(position, 3));
  geometry.setAttribute("normal", new BufferAttribute(normal, 3));
  geometry.setAttribute("uv", new BufferAttribute(uv, 2));
  geometry.setAttribute("skinIndex", new BufferAttribute(skinIndex, 4));
  geometry.setAttribute("skinWeight", new BufferAttribute(skinWeight, 4));
  geometry.setAttribute("color", new BufferAttribute(color, 3));
  geometry.setAttribute("trim", new BufferAttribute(trim, 4));
  if (decal) geometry.setAttribute("decal", new BufferAttribute(decal, 3));
  return geometry;
};

/** The inside of the hat someone wears, in their own head shape. */
export const liningOf = (
  parts: PartSet,
  pieces: readonly Piece[],
  shapes: Readonly<Record<string, number>>,
): HatLining | null => {
  const hat = pieces.find((piece) => HATS.has(piece.part));
  const part = hat && parts.get(hat.part);
  return part ? new HatLining(applyShapes(part, shapes).position, part.index) : null;
};

const triple = (part: PartGeometry, i: number): [number, number, number] => [
  part.position[i * 3],
  part.position[i * 3 + 1],
  part.position[i * 3 + 2],
];

/**
 * Tiles seen from behind read right to left. Turning the rectangle rather than the vertices keeps
 * `decal.x` continuous where front meets back, so sleeves never sweep across the lettering.
 */
export const DECAL_RECTS = TILES.map(({ at: [x, y, w, h], side }) =>
  side > 0 ? [x, y, w, h] : [x + w, y, -w, h],
);
