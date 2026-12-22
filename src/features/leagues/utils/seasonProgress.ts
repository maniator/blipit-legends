import { getTotalGameDays, hasPlayoffs } from "@blipit/league";
import type { SeasonRecord } from "@feat/league/storage/types";

import { playoffsWord } from "./playoffNames";

export interface SeasonProgress {
  /** Counted from 1, and never past the last day. */
  day: number;
  totalDays: number;
  /** What is being played now that the regular season is over, such as "The final", or null. */
  playoffs: string | null;
}

/** How far a season has come. Playoff games aren't days of the season. */
export const seasonProgressOf = ({
  preset,
  seasonLength,
  currentGameDay,
  status,
  playoffFormat,
}: SeasonRecord): SeasonProgress => {
  const totalDays = getTotalGameDays(preset, seasonLength);
  const isInPlayoffs =
    status === "active" && hasPlayoffs({ playoffFormat }) && currentGameDay >= totalDays;
  return {
    day: Math.min(currentGameDay + 1, totalDays),
    totalDays,
    playoffs: isInPlayoffs ? `The ${playoffsWord({ playoffFormat })}` : null,
  };
};
