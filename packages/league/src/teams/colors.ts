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
