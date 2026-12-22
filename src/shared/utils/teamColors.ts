import { fnv1a } from "@storage/hash";
import type { TeamColors, TeamRecord } from "@storage/types";

/** Colors offered in the team editor. Every automatic color is one of them. */
export const TEAM_COLOR_OPTIONS: readonly { name: string; value: string }[] = [
  { name: "Navy", value: "#0b2a5b" },
  { name: "Midnight", value: "#12284b" },
  { name: "Slate", value: "#263746" },
  { name: "Blue", value: "#1757a6" },
  { name: "Sky blue", value: "#62b5e5" },
  { name: "Powder blue", value: "#a4c8e1" },
  { name: "Teal", value: "#0f6b73" },
  { name: "Aqua", value: "#00a3ad" },
  { name: "Forest green", value: "#0a5c3a" },
  { name: "Kelly green", value: "#00843d" },
  { name: "Lime", value: "#97c93d" },
  { name: "Yellow", value: "#ffd700" },
  { name: "Gold", value: "#f0b323" },
  { name: "Old gold", value: "#e0a526" },
  { name: "Orange", value: "#e35205" },
  { name: "Burnt orange", value: "#c25a12" },
  { name: "Red", value: "#c8102e" },
  { name: "Crimson", value: "#9d1c2b" },
  { name: "Maroon", value: "#5c1f33" },
  { name: "Pink", value: "#e45c96" },
  { name: "Violet", value: "#7d55c7" },
  { name: "Purple", value: "#4b2a7b" },
  { name: "Rust", value: "#7a2b1d" },
  { name: "Vegas gold", value: "#b9a16b" },
  { name: "Cream", value: "#e8d9b5" },
  { name: "White", value: "#f2f2f2" },
  { name: "Silver", value: "#a7b1b7" },
  { name: "Black", value: "#1d1d1f" },
];

/** Order matters: a team's id picks an index, so changing this list repaints existing teams. */
const AUTO_COLORS: readonly TeamColors[] = [
  { primary: "#0b2a5b", secondary: "#c8102e" },
  { primary: "#9d1c2b", secondary: "#1d1d1f" },
  { primary: "#0a5c3a", secondary: "#e0a526" },
  { primary: "#1d1d1f", secondary: "#e35205" },
  { primary: "#1757a6", secondary: "#f2f2f2" },
  { primary: "#4b2a7b", secondary: "#b9a16b" },
  { primary: "#0f6b73", secondary: "#f0b323" },
  { primary: "#7a2b1d", secondary: "#e8d9b5" },
  { primary: "#263746", secondary: "#62b5e5" },
  { primary: "#c25a12", secondary: "#12284b" },
];

/** Largest OKLab distance at which two caps still look like the same color, such as two navies. */
const LOOKS_ALIKE = 0.125;

/** Main colors this light can't be told from a white home jersey, so the road jersey goes gray. */
const PALE_LUMINANCE = 0.3;

const HOME_WHITE = "#e9e8e4";
const ROAD_GRAY = "#9ea2a7";
const LETTER_WHITE = "#f5f5f2";
const LETTER_BLACK = "#17181b";

/** Hash of `text` as a number from 0 up to 1. Never touches the game's random sequence. */
const unitHash = (text: string): number => {
  const a = (parseInt(fnv1a(text), 16) + 0x6d2b79f5) >>> 0;
  let t = Math.imul(a ^ (a >>> 15), a | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** The colors a team wears until somebody picks some. The same id always gives the same pair. */
export const autoTeamColors = (teamId: string): TeamColors =>
  AUTO_COLORS[Math.floor(unitHash(`club:${teamId}`) * AUTO_COLORS.length)];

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

export const teamColorsOf = (team: Pick<TeamRecord, "id" | "colors">): TeamColors =>
  parseTeamColors(team.colors) ?? autoTeamColors(team.id);

const linearRgb = (hex: string): [number, number, number] => {
  const channel = (start: number) => {
    const c = parseInt(hex.slice(start, start + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return [channel(1), channel(3), channel(5)];
};

const luminance = (hex: string): number => {
  const [r, g, b] = linearRgb(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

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

export const colorsLookAlike = (a: string, b: string): boolean => {
  const from = okLab(a);
  const to = okLab(b);
  return Math.hypot(from[0] - to[0], from[1] - to[1], from[2] - to[2]) < LOOKS_ALIKE;
};

/**
 * What each team wears when they meet: [away, home]. The home team always keeps its colors. A road
 * team whose main color looks like the home team's swaps it with its accent, or, if that is also
 * too close, wears black or silver with its own main color as the accent.
 */
export const matchupColors = (
  away: TeamColors,
  home: TeamColors,
): readonly [away: TeamColors, home: TeamColors] => {
  const clashes = (color: string) => colorsLookAlike(color, home.primary);
  if (!clashes(away.primary)) return [away, home];
  // No color looks like both black and silver, so one of the last two always works.
  const main = clashes("#1d1d1f") ? "#a7b1b7" : "#1d1d1f";
  const primary = clashes(away.secondary) ? main : away.secondary;
  return [{ primary, secondary: away.primary }, home];
};

const contrast = (a: string, b: string): number => {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
};

const readableOn = (background: string, color: string): string => {
  if (contrast(background, color) > 2.2) return color;
  return luminance(background) > 0.35 ? LETTER_BLACK : LETTER_WHITE;
};

/** The main color where it reads well, or else the clearer of the two. Same rule as in 3D games. */
const letterColor = (jersey: string, { primary, secondary }: TeamColors): string => {
  if (contrast(jersey, primary) >= 3) return primary;
  const clearer = contrast(jersey, primary) > contrast(jersey, secondary) ? primary : secondary;
  return readableOn(jersey, clearer);
};

export interface UniformColors {
  cap: string;
  capLetter: string;
  jersey: string;
  lettering: string;
  pants: string;
}

/** White at home; the main color over gray pants on the road, or all gray if that color is pale. */
export const uniformColors = (colors: TeamColors, site: "home" | "road"): UniformColors => {
  const { primary, secondary } = colors;
  const roadJersey = luminance(primary) < PALE_LUMINANCE ? primary : ROAD_GRAY;
  const jersey = site === "home" ? HOME_WHITE : roadJersey;
  return {
    cap: primary,
    capLetter: readableOn(primary, secondary),
    jersey,
    lettering: letterColor(jersey, colors),
    pants: site === "home" ? HOME_WHITE : ROAD_GRAY,
  };
};
