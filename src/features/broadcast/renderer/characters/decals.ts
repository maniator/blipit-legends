import type { CharacterSpec } from "@feat/broadcast/renderer/types";
import { CanvasTexture, Color, SRGBColorSpace } from "three";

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
/** A texel that is always transparent, for everything without lettering. */
export const DECAL_BLANK: readonly [number, number] = [0.99, 0.01];

const FONT = '"Arial Narrow", "Roboto Condensed", "Helvetica Neue", Arial, sans-serif';
const css = (hex: number) => `#${new Color(hex).getHexString()}`;

interface Lettering {
  text: string;
  x: number;
  y: number;
  height: number;
  maxWidth: number;
  arch?: number;
  fill: string;
  edge: string;
}

const letter = (g: CanvasRenderingContext2D, options: Lettering) => {
  const { text, x, y, height, maxWidth, arch = 0, fill, edge } = options;
  g.font = `900 ${height}px ${FONT}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.lineJoin = "round";
  const gap = height * 0.05;
  const widths = [...text].map((c) => g.measureText(c).width + gap);
  const total = widths.reduce((a, b) => a + b, 0);
  const squeeze = Math.min(1, maxWidth / total);
  let cursor = -total / 2;
  [...text].forEach((c, i) => {
    const middle = cursor + widths[i] / 2;
    cursor += widths[i];
    const t = total > 0 ? middle / (total / 2) : 0;
    g.save();
    g.translate(x + middle * squeeze, y + arch * t * t);
    g.rotate(Math.atan2(2 * arch * t, (total * squeeze) / 2));
    g.scale(squeeze, 1);
    g.strokeStyle = edge;
    g.lineWidth = height * 0.16;
    g.strokeText(c, 0, 0);
    g.fillStyle = fill;
    g.fillText(c, 0, 0);
    g.restore();
  });
};

export const createDecals = (
  spec: CharacterSpec,
  outfit: Outfit,
  width: number,
): CanvasTexture | null => {
  if (!spec.look || typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = width / 2;
  const g = canvas.getContext("2d");
  if (!g) return null;
  const { jersey, cap } = outfit.paints;
  const fill = css(jersey.trim);
  const edge = css(contrasting(jersey.trim, jersey.base, 0xf5f5f2));
  const h = canvas.height;
  // Clear pixels are black, which would bleed a dark outline around the jersey's lettering.
  g.fillStyle = "rgba(255, 255, 255, 0.004)";
  g.fillRect(0, 0, width / 2, h);
  g.fillRect(width / 2, 0, width / 2, h / 2);

  letter(g, {
    text: spec.jerseyName.toUpperCase(),
    x: width * 0.25,
    y: h * 0.15,
    height: h * 0.13,
    maxWidth: width * 0.4,
    arch: h * 0.035,
    fill,
    edge: "transparent",
  });
  letter(g, {
    text: spec.jerseyNumber,
    x: width * 0.25,
    y: h * 0.57,
    height: h * 0.54,
    maxWidth: width * 0.34,
    fill,
    edge,
  });
  letter(g, {
    text: spec.look.abbreviation.toUpperCase(),
    x: width * 0.75,
    y: h * 0.19,
    height: h * 0.25,
    maxWidth: width * 0.4,
    fill,
    edge,
  });
  letter(g, {
    text: spec.look.abbreviation.slice(0, 1).toUpperCase(),
    x: width * 0.625,
    y: h * 0.75,
    height: h * 0.36,
    maxWidth: width * 0.2,
    fill: css(cap.trim),
    edge: css(cap.base),
  });

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
};
