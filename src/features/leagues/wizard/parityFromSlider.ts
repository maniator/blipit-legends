import type { AutogenParity } from "@feat/league/autogen/generateLeagueTeams";

/**
 * How evenly matched the generated teams are, for a slider that runs from lopsided (0) to
 * balanced (100). Moving it to the right never makes the teams less even, and the middle, where
 * it starts, already gives balanced teams.
 */
export function parityFromSlider(value: number): AutogenParity {
  if (value <= 25) return "random";
  if (value < 50) return "mixed";
  return "balanced";
}

/** What each choice is called on screen. */
export const PARITY_LABELS: Record<AutogenParity, string> = {
  random: "Lopsided",
  mixed: "Uneven",
  balanced: "Balanced",
};
