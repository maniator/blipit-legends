import type { TeamColors } from "@storage/types";

import { colorDistance, lightnessOf, toHex, toLab, withLightness } from "./color";

export interface Palette {
  main: string;
  mainShade: string;
  mainLight: string;
  accent: string;
  accentShade: string;
  accentLight: string;
  /** The lighter of main and accent. */
  brighter: string;
  /** The darker of main and accent. */
  darker: string;
  cream: string;
  creamShade: string;
  ink: string;
  dough: string;
  doughShade: string;
  doughLight: string;
  gold: string;
  goldShade: string;
  tongue: string;
}

const CREAM = "#fff8ea";

const FIXED_COLORS = {
  cream: CREAM,
  creamShade: "#ead7b4",
  dough: "#f2cf94",
  doughShade: "#d9a35f",
  doughLight: "#fbe5bd",
  gold: "#ffc53a",
  goldShade: "#d9921c",
  tongue: "#e8705f",
};

const DEFAULT_MAIN = "#1757a6";
const DEFAULT_ACCENT = "#f0b323";

const readHex = (color: string, otherwise: string): string => {
  if (/^#[0-9a-f]{6}$/i.test(color)) return color.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(color)) return color.toLowerCase().replace(/[0-9a-f]/g, "$&$&");
  return otherwise;
};

/** Almost black, with a hint of the team's darker color. */
const inkFrom = (color: string): string => {
  const [, a, b] = toLab(color);
  const hint = Math.min(1, 0.035 / (Math.hypot(a, b) || 1));
  return toHex([0.185, a * hint, b * hint]);
};

/** Very dark colors get lighter, so that the ink lines still show on them. */
const liftFromInk = (color: string): string => {
  const lightness = lightnessOf(color);
  return lightness < 0.41 ? withLightness(color, 0.36 + lightness * 0.16, 1.15) : color;
};

const pushAway = (accent: string, main: string): string => {
  if (colorDistance(main, accent) >= 0.17) return accent;
  const lightness = lightnessOf(main);
  return lightness > 0.62
    ? withLightness(accent, 0.4)
    : withLightness(accent, Math.min(0.86, lightness + 0.3), 0.8);
};

const shade = (color: string): string =>
  withLightness(color, Math.max(0.27, lightnessOf(color) * 0.81), 0.88);

const tint = (color: string): string => {
  const lightness = lightnessOf(color);
  if (lightness > 0.93) return "#ffffff";
  return withLightness(color, lightness + (1 - lightness) * 0.38, 0.8);
};

export const createPalette = ({ primary, secondary }: TeamColors): Palette => {
  const first = readHex(primary, DEFAULT_MAIN);
  const second = readHex(secondary, DEFAULT_ACCENT);
  const main = liftFromInk(first);
  const accent = pushAway(liftFromInk(second), main);
  const mainIsBrighter = lightnessOf(main) > lightnessOf(accent);
  return {
    ...FIXED_COLORS,
    main,
    mainShade: shade(main),
    mainLight: tint(main),
    accent,
    accentShade: shade(accent),
    accentLight: tint(accent),
    brighter: mainIsBrighter ? main : accent,
    darker: mainIsBrighter ? accent : main,
    ink: inkFrom(lightnessOf(first) < lightnessOf(second) ? first : second),
  };
};
