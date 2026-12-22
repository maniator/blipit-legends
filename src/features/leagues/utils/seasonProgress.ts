import { FINAL_FORMAT, getTotalGameDays } from "@blipit/league";
import type { SeasonRecord } from "@feat/league/storage/types";

export interface SeasonProgress {
  /** Counted from 1, and never past the last day. */
  day: number;
  totalDays: number;
  /** Whether the regular season is over and the final is being played. */
  isInFinal: boolean;
}

/** How far a season has come. The games of the final aren't days of the season. */
export const seasonProgressOf = ({
  preset,
  seasonLength,
  currentGameDay,
  status,
  playoffFormat,
}: SeasonRecord): SeasonProgress => {
  const totalDays = getTotalGameDays(preset, seasonLength);
  return {
    day: Math.min(currentGameDay + 1, totalDays),
    totalDays,
    isInFinal: status === "active" && playoffFormat === FINAL_FORMAT && currentGameDay >= totalDays,
  };
};
