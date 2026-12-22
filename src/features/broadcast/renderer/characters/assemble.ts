import REST from "@feat/broadcast/motion/skeletonRest.json";
import { BufferAttribute, BufferGeometry, Color } from "three";

import type { PartGeometry, PartSet } from "./assets";
import { withCuff } from "./battingGlove";
import { DECAL_TILES } from "./decals";
import { isOnHead, LARGER, settleHead } from "./head";
import { markAt } from "./leagueMark";
import type { Outfit, Paint, Piece } from "./outfit";
import { MIRRORED_BONES, ZONES } from "./rig";
import { applyShapes } from "./shape";
import { ABOVE_EARS, goesUnder, HatLining, HATS, tuckChest, tuckUnder } from "./tuck";
import { turnedBat } from "./turnedBat";

const TILES = Object.values(DECAL_TILES);
const TILE = Object.fromEntries(Object.keys(DECAL_TILES).map((name, i) => [name, i]));
/** The front panel of the cap, in the bind pose. */
const CAP_FRONT = 1.806;

/** Which lettering tile a vertex belongs to, and where it falls on it (−0.5 … 0.5). */
export const decalAt = (part: string, x: number, y: number, z: number): number[] => {
  const hat = part === "cap" || part === "helmet";
  const name = part === "jersey" ? (z > 0 ? "chest" : "back") : hat ? "cap" : null;
  if (!name) return [9, 9, 0];
  const { covers } = DECAL_TILES[name];
  // Behind the front panel the crown climbs steadily out of the tile, so nothing jumps across it.
  const behind = hat ? Math.max(0, 0.07 - z) * 20 : 0;
  const middle = hat ? CAP_FRONT : covers[1];
  return [(x - covers[0]) / covers[2], (y - middle) / covers[3] + behind, TILE[name]];
};

/** Which texture a part wears; the shaders pick by this number. */
export const SHEETS = {
  kit: { default: 0, jersey: 1, pants: 2, pants_high: 2, plain: 3 },
  skin: { default: 1, head: 0 },
} as const;
const PLAIN: ReadonlySet<string> = new Set(["collar", "undershirt", "cap", "helmet"]);

const sheetOf = (part: string, kit: boolean): number => {
  if (!kit) return part === "head" ? SHEETS.skin.head : SHEETS.skin.default;
  if (PLAIN.has(part)) return SHEETS.kit.plain;
  return part === "jersey"
    ? SHEETS.kit.jersey
    : part.startsWith("pants")
      ? SHEETS.kit.pants
      : SHEETS.kit.default;
};

const SHOULDER = REST.bones.upperarm_l.position;
const ELBOW = REST.bones.lowerarm_l.position;
const UPPER_ARM = ELBOW.map((e, k) => e - SHOULDER[k]);
const LENGTH = UPPER_ARM.reduce((n, d) => n + d * d, 0);
/** The flank hangs below the shoulder too, but further from the bone than any sleeve. */
const SLEEVE_RADIUS = 0.11;
/** 0 at the shoulder and 1 at the elbow; −1 on the trunk. */
export const alongArm = (x: number, y: number, z: number): number => {
  if (Math.abs(x) <= 0.17) return -1;
  const q = [Math.abs(x) - SHOULDER[0], y - SHOULDER[1], z - SHOULDER[2]];
  const t = q.reduce((n, d, k) => n + d * UPPER_ARM[k], 0) / LENGTH;
  const off = Math.hypot(...q.map((d, k) => d - UPPER_ARM[k] * t));
  return off > SLEEVE_RADIUS ? -1 : t;
};

/** Height where the forehead or nape meets a hat, and how far below it the hat's shade reaches. */
const SHADE = 0.034;
const underBrim = (y: number, z: number, helmet: boolean): number => {
  const rim = z > 0.06 ? (helmet ? 1.752 : 1.759) : helmet ? 1.719 : 1.735;
  const t = Math.min(1, Math.max(0, (y - rim + SHADE) / SHADE));
  return 1 - 0.5 * t * t * (3 - 2 * t);
};

const FALLBACK: Paint = { base: 0x888888, trim: 0x888888 };

/**
 * Merges the chosen parts into one skinned geometry with the wearer's shape and colors.
 * `lettering` marks clothes and gear, as opposed to skin.
 */
export const assemble = (
  parts: PartSet,
  pieces: readonly Piece[],
  outfit: Outfit,
  shapes: Readonly<Record<string, number>>,
  lettering: boolean,
  hat: { lining: HatLining; gap: number; helmet: boolean } | null = null,
  /** Shapes that stay adjustable, in the order of the mesh's influences. */
  live: readonly string[] = [],
): BufferGeometry => {
  const chosen = pieces.flatMap((piece) => {
    const part = parts.get(piece.part);
    if (!part) return [];
    const cuffed = piece.part === "hand" && outfit.paints.hand?.covers;
    if (piece.part === "bat") return [{ piece, part: turnedBat(part) }];
    return [{ piece, part: cuffed ? withCuff(part) : part }];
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
  const rest = new Float32Array(vertices * 4);
  const sheet = new Uint8Array(vertices);
  const decal = lettering ? new Float32Array(vertices * 3) : null;
  const mark = lettering ? new Uint8Array(vertices) : null;
  const movable = chosen.some(({ part }) => live.some((name) => part.shapes.has(name)));
  const moves = movable ? live.map(() => new Float32Array(vertices * 3)) : [];
  const index = vertices > 65535 ? new Uint32Array(corners) : new Uint16Array(corners);

  const paints = ZONES.map((zone) => {
    const paint = outfit.paints[zone] ?? FALLBACK;
    const base = new Color(paint.base);
    const second = new Color(paint.trim);
    const extra = lettering ? (paint.rough ?? paint.metal ?? 0) : paint.covers ? 1 : 0;
    return { base, second, extra };
  });

  let v = 0;
  let f = 0;
  for (const { piece, part } of chosen) {
    const shaped = applyShapes(part, shapes);
    const flip = piece.mirrored ? -1 : 1;
    let placed = shaped.position;
    if (hat && goesUnder(piece.part))
      placed = tuckUnder(placed, hat.lining, hat.gap, hat.helmet ? ABOVE_EARS : undefined);
    if (piece.part === "head") placed = tuckChest(placed, shapes.lean);
    if (isOnHead(piece.part)) placed = settleHead(placed);
    position.set(placed, v * 3);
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
      const [x, y, z] = triple(part, i);
      if (piece.part === "head") color.fill(hat ? underBrim(y, z, hat.helmet) : 1, at, at + 3);
      rest.set([x * flip, y, z, alongArm(x, y, z)], (v + i) * 4);
      sheet[v + i] = sheetOf(piece.part, lettering);
      second.toArray(trim, (v + i) * 4);
      trim[(v + i) * 4 + 3] = extra;
      // Lettering is placed on the unshaped body, so it stretches with a bigger chest.
      decal?.set(decalAt(piece.part, x * flip, y, z), at);
      if (mark)
        mark[v + i] = markAt(piece.part, ZONES[part.zone[i]], part.normal[i * 3 + 2], x * flip);
    }
    for (let t = 0; t < part.index.length; t += 3) {
      index[f + t] = v + part.index[t];
      index[f + t + 1] = v + part.index[t + (flip < 0 ? 2 : 1)];
      index[f + t + 2] = v + part.index[t + (flip < 0 ? 1 : 2)];
    }
    moves.forEach((move, k) => {
      const offsets = part.shapes.get(live[k]);
      if (!offsets) return;
      // Expressions grow with the face, or eyelids would stop short of closing.
      const grown = piece.part === "head" ? offsets.map((d) => d * (1 + LARGER)) : offsets;
      move.set(grown, v * 3);
    });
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
  geometry.setAttribute("rest", new BufferAttribute(rest, 4));
  geometry.setAttribute("sheet", new BufferAttribute(sheet, 1));
  if (movable) {
    geometry.morphAttributes.position = moves.map((move) => new BufferAttribute(move, 3));
    geometry.morphTargetsRelative = true;
  }
  if (decal) geometry.setAttribute("decal", new BufferAttribute(decal, 3));
  if (mark) geometry.setAttribute("mark", new BufferAttribute(mark, 1));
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
  if (!part) return null;
  const position = applyShapes(part, shapes).position;
  if (!hat.mirrored) return new HatLining(position, part.index);
  return new HatLining(
    position.map((value, i) => (i % 3 === 0 ? -value : value)),
    part.index,
  );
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
