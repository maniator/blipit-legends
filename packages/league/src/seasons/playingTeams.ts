import type { SeasonRecord } from "./types";

/**
 * The season that each playing team is in, by the team's id. A team plays in one league at a time;
 * once its season has ended it is free again.
 */
export const seasonByPlayingTeam = <T extends Pick<SeasonRecord, "status" | "leagues">>(
  seasons: readonly T[],
): Map<string, T> =>
  new Map(
    seasons
      .filter(({ status }) => status === "active")
      .flatMap((season) =>
        season.leagues.flatMap(({ teamIds }) => teamIds.map((id) => [id, season] as const)),
      ),
  );
