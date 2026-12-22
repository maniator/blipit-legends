import type { TeamLook } from "@feat/broadcast/renderer/types";
import { cosmeticFor } from "@feat/broadcast/timeline/cosmetic";
import type { State } from "@feat/gameplay/context/index";

/** Uniform palettes; the game stores no team colors, so each club keeps one derived from its id. */
const PALETTES: readonly (readonly [primary: string, secondary: string])[] = [
  ["#0b2a5b", "#c8102e"],
  ["#9d1c2b", "#1d1d1f"],
  ["#0a5c3a", "#e0a526"],
  ["#1d1d1f", "#e35205"],
  ["#1757a6", "#f2f2f2"],
  ["#4b2a7b", "#b9a16b"],
  ["#0f6b73", "#f0b323"],
  ["#7a2b1d", "#e8d9b5"],
  ["#263746", "#62b5e5"],
  ["#c25a12", "#12284b"],
];

const initials = (label: string): string => {
  const words = label
    .replace(/[^\p{L}\p{N} ]/gu, "")
    .split(/\s+/)
    .filter(Boolean);
  const text = words.length >= 3 ? words.map((w) => w[0]).join("") : (words[0] ?? "BL");
  return text.slice(0, 3).toUpperCase();
};

/** [away, home] colors and lettering. Two clubs in one game never share a palette. */
export const teamLooks = (state: State): readonly [TeamLook, TeamLook] => {
  const [away, home] = state.teams.map((id) =>
    Math.floor(cosmeticFor(`club:${id}`).next() * PALETTES.length),
  );
  const awayIndex = away === home ? (away + 3) % PALETTES.length : away;
  return [awayIndex, home].map(
    (palette, team): TeamLook => ({
      primary: PALETTES[palette][0],
      secondary: PALETTES[palette][1],
      home: team === 1,
      abbreviation: initials(state.teamLabels?.[team] ?? state.teams[team]),
    }),
  ) as [TeamLook, TeamLook];
};
