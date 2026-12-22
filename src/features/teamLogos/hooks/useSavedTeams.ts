import * as React from "react";

import { CustomTeamStore } from "@feat/customTeams/storage/customTeamStore";
import { appLog } from "@shared/utils/logger";

import type { TeamRecord } from "@storage/types";

/** Every saved team by id, for its colors and logo. Null until they have been looked up. */
export const useSavedTeams = (): ReadonlyMap<string, TeamRecord> | null => {
  const [teams, setTeams] = React.useState<ReadonlyMap<string, TeamRecord> | null>(null);
  React.useEffect(() => {
    let wanted = true;
    CustomTeamStore.listCustomTeams({ includeArchived: true, withRoster: false })
      .catch((error: unknown) => {
        // The logos then come from the names alone, in automatic colors.
        appLog.warn("[teamLogos] Could not read the saved teams:", error);
        return [];
      })
      .then((saved) => wanted && setTeams(new Map(saved.map((team) => [team.id, team]))));
    return () => {
      wanted = false;
    };
  }, []);
  return teams;
};
