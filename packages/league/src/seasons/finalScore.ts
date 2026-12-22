import type { SeasonGameRecord } from "./types";

/** The score of a finished game, or null for a game that has none. */
export function finalScoreOf({
  status,
  boxscore,
}: SeasonGameRecord): { homeScore: number; awayScore: number } | null {
  if (status !== "completed" || !boxscore) return null;
  const { homeScore, awayScore } = boxscore as Record<string, unknown>;
  if (typeof homeScore !== "number" || typeof awayScore !== "number") return null;
  return { homeScore, awayScore };
}
