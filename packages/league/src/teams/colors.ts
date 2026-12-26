import type { TeamColors } from "./types";

const parseHex = (value: unknown): string | undefined =>
  typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : undefined;

/** Returns clean colors, or undefined when either one isn't a #rrggbb value. */
export const parseTeamColors = (value: unknown): TeamColors | undefined => {
  if (!value || typeof value !== "object") return undefined;
  const { primary, secondary } = value as Partial<Record<keyof TeamColors, unknown>>;
  const main = parseHex(primary);
  const accent = parseHex(secondary);
  return main && accent ? { primary: main, secondary: accent } : undefined;
};

/** Home jersey cloth. The editor and the 3D outfits share this white. */
export const HOME_WHITE = "#e9e8e4";
/** Road pants, and the road jersey when the club color would pass for white. */
export const ROAD_GRAY = "#9ea2a7";

/** Largest OKLab distance at which two caps still look like the same color, such as two navies. */
const LOOKS_ALIKE = 0.125;

const linearRgb = (hex: string): [number, number, number] => {
  const channel = (start: number) => {
    const c = parseInt(hex.slice(start, start + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return [channel(1), channel(3), channel(5)];
};

/** How light a color is, from 0 (black) to 1 (white). */
export const luminance = (hex: string): number => {
  const [r, g, b] = linearRgb(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** Lighter than this, a road jersey would pass for the home whites. */
const PALE_ROAD = 0.3;

/** The road jersey: the club color, or gray when that color could pass for white. */
export const roadJersey = (primary: string): string =>
  luminance(primary) < PALE_ROAD ? primary : ROAD_GRAY;

/** OKLab, where equal distances look about equally different. */
const okLab = (hex: string): [number, number, number] => {
  const [r, g, b] = linearRgb(hex);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
};

/** How different two colors look, from 0 (the same) to about 1 (black and white). */
export const colorDistance = (a: string, b: string): number => {
  const from = okLab(a);
  const to = okLab(b);
  return Math.hypot(from[0] - to[0], from[1] - to[1], from[2] - to[2]);
};

export const colorsLookAlike = (a: string, b: string): boolean => colorDistance(a, b) < LOOKS_ALIKE;
