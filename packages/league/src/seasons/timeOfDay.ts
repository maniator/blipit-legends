import { fnv1a } from "../base";

export type TimeOfDay = "day" | "sunset" | "night";

/** How many of every 20 games start then. The rest start at sunset. */
const NIGHT_GAMES = 12;
const DAY_GAMES = 5;

/**
 * When a scheduled game is played, worked out from its `derivedSeed` instead of stored, so that
 * leagues from before this rule have it too. A change here changes the schedule of every league.
 */
export const scheduledTimeOfDay = (derivedSeed: string): TimeOfDay => {
  const slot = parseInt(fnv1a(`time of day:${derivedSeed}`), 16) % 20;
  if (slot < NIGHT_GAMES) return "night";
  return slot < NIGHT_GAMES + DAY_GAMES ? "day" : "sunset";
};
