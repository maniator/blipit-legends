import * as React from "react";

import type { SeasonTeamRecord } from "@feat/league/storage/types";
import { seasonTeamLogo } from "@feat/leagues/utils/seasonTeamLogo";
import { useSavedTeams } from "@feat/teamLogos/hooks/useSavedTeams";
import type { TeamWithLogo } from "@feat/teamLogos/logoTeam";

/** What to draw as the logo of each season team, by its id in the season. Empty while loading. */
export const useSeasonLogos = (
  seasonTeams: readonly SeasonTeamRecord[],
): ReadonlyMap<string, TeamWithLogo> => {
  const savedTeams = useSavedTeams();
  return React.useMemo(
    () =>
      new Map(
        savedTeams
          ? seasonTeams.map((team) => [
              team.id,
              savedTeams.get(team.customTeamId) ?? seasonTeamLogo(team),
            ])
          : [],
      ),
    [savedTeams, seasonTeams],
  );
};
