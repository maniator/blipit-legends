import { CanvasTexture, Color } from "three";

import type { CharacterSpec, ChestLogoSize } from "../types";
import { type BlockText, canDraw, drawBlock } from "./blockLetters";
import { contrasting, type Outfit } from "./outfit";

/**
 * Lettering lives on one small texture per player, split into tiles. Each tile covers a flat
 * rectangle of the bind pose (metres), projected straight onto the front or back of the body.
 */
interface Tile {
  /** Fractions of the texture: x, y (from the top), width, height. */
  at: readonly [number, number, number, number];
  /** Bind-pose rectangle: centre x, centre y, width, height. */
  covers: readonly [number, number, number, number];
  side: 1 | -1;
}

export const DECAL_TILES: Record<string, Tile> = {
  back: { at: [0, 0, 0.5, 1], covers: [0, 1.335, 0.44, 0.44], side: -1 },
  chest: { at: [0.5, 0, 0.5, 0.5], covers: [0, 1.32, 0.4, 0.2], side: 1 },
  cap: { at: [0.5, 0.5, 0.25, 0.5], covers: [0, 0, 0.1, 0.1], side: 1 },
};
/** Center x, center y and size of a logo on the chest, in metres of the bind pose. */
export const CHEST_LOGOS: Record<ChestLogoSize, readonly [number, number, number]> = {
  small: [0.088, 1.353, 0.12],
  big: [0, 1.325, 0.22],
};
/** A texel that is always transparent, for everything without lettering. */
export const DECAL_BLANK: readonly [number, number] = [0.99, 0.01];

const FONT = '"Arial Narrow", "Roboto Condensed", "Helvetica Neue", Arial, sans-serif';
/** The texture says where cloth is sewn on, green, and where that is the letter itself, also red. */
const EDGE = "#0f0";
const FILL = "#ff0";

/** Colors of the border and the letter, on the jersey and then on the cap. */
export const decalInks = ({ paints: { jersey, cap } }: Outfit): Color[] =>
  [
    contrasting(jersey.trim, 0xf5f5f2, jersey.base),
    jersey.trim,
    contrasting(cap.trim, 0xf5f5f2, cap.base),
    cap.trim,
  ].map((hex) => new Color(hex));

/** Block letters where the alphabet has them; anything else falls back to a font on the device. */
const letter = (g: CanvasRenderingContext2D, options: BlockText) => {
  if (canDraw(options.text)) return drawBlock(g, options);
  const { x, y, height, maxWidth, layers } = options;
  const text = options.text.toUpperCase();
  g.save();
  g.font = `900 ${height * 1.2}px ${FONT}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.lineJoin = "round";
  for (const { color, grow } of layers) {
    g.fillStyle = g.strokeStyle = color;
    g.lineWidth = grow * 2 * height;
    if (grow > 0) g.strokeText(text, x, y, maxWidth);
    g.fillText(text, x, y, maxWidth);
  }
  g.restore();
};

export const createDecals = (spec: CharacterSpec, width: number): CanvasTexture | null => {
  if (!spec.look || typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = width / 2;
  const g = canvas.getContext("2d");
  if (!g) return null;
  const h = canvas.height;
  g.fillStyle = "#000";
  g.fillRect(0, 0, width, h);
  const sewn = (grow: number) => [
    { color: EDGE, grow },
    { color: FILL, grow: 0 },
  ];
  letter(g, {
    text: spec.jerseyName,
    x: width * 0.25,
    y: h * 0.17,
    height: h * 0.15,
    maxWidth: width * 0.36,
    arch: h * 0.006,
    weight: 0.19,
    layers: [{ color: FILL, grow: 0 }],
  });
  letter(g, {
    text: spec.jerseyNumber,
    x: width * 0.25,
    y: h * 0.56,
    height: h * 0.45,
    maxWidth: width * 0.32,
    weight: 0.21,
    layers: sewn(0.028),
  });
  letter(g, {
    text: spec.look.abbreviation,
    x: width * 0.75,
    y: h * 0.17,
    height: h * 0.235,
    maxWidth: width * 0.44,
    arch: h * 0.006,
    weight: 0.23,
    layers: sewn(0.04),
  });
  letter(g, {
    text: spec.look.abbreviation.slice(0, 1),
    x: width * 0.625,
    y: h * 0.75,
    height: h * 0.31,
    maxWidth: width * 0.2,
    weight: 0.24,
    layers: sewn(0.035),
  });

  const texture = new CanvasTexture(canvas);
  texture.anisotropy = 4;
  return texture;
};
