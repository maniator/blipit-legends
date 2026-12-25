import { colorsLookAlike, luminance, parseTeamColors } from "@blipit/league";

import { fnv1a } from "@storage/hash";
import type { TeamColors, TeamRecord } from "@storage/types";

export { colorsLookAlike, parseTeamColors };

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

/**
 * For teams without saved colors. Order matters: a team's id picks an index, so changing this list
 * repaints existing teams. New generated teams get theirs from `pickClubColors` instead.
 */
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

/** Main colors this light can't be told from a white home jersey, so the road jersey goes gray. */
const PALE_LUMINANCE = 0.3;

const HOME_WHITE = "#e9e8e4";
const ROAD_GRAY = "#5a5f64";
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

export const teamColorsOf = (team: Pick<TeamRecord, "id" | "colors">): TeamColors =>
  parseTeamColors(team.colors) ?? autoTeamColors(team.id);

/**
 * What each team wears when they meet: [away, home]. The home team always keeps its colors. A road
 * team whose main color looks like the home team's swaps it with its accent (if dark), or wears
 * black/silver so the road jersey stays a chosen or high-contrast color instead of grey.
 */
export const matchupColors = (
  away: TeamColors,
  home: TeamColors,
): readonly [away: TeamColors, home: TeamColors] => {
  const clashes = (color: string) => colorsLookAlike(color, home.primary);
  if (!clashes(away.primary)) return [away, home];
  // Prefer a dark accent when available so the road jersey stays the team's color instead of grey.
  const secondaryDark = luminance(away.secondary) < PALE_LUMINANCE && !clashes(away.secondary);
  const main = clashes("#1d1d1f") ? "#a7b1b7" : "#1d1d1f";
  const primary = secondaryDark ? away.secondary : main;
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

/** White or black, whichever reads best on `background`. */
export const textOn = (background: string): string =>
  contrast(background, LETTER_WHITE) >= contrast(background, LETTER_BLACK)
    ? LETTER_WHITE
    : LETTER_BLACK;

/** The same for small text, which needs more contrast: at least 4.5 to 1 on any color. */
export const smallTextOn = (background: string): string =>
  contrast(background, "#ffffff") >= contrast(background, "#000000") ? "#ffffff" : "#000000";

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
