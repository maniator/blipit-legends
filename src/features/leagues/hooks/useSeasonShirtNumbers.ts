import * as React from "react";

import type { SeasonTeamRecord } from "@feat/league/storage/types";
import { seasonShirtNumbers } from "@feat/leagues/utils/seasonShirtNumbers";
import { NO_SHIRT_NUMBERS } from "@shared/utils/teamShirtNumbers";

import type { PlayerRecord } from "@storage/types";

import { useStoredRecords } from "./useStoredRecords";

/** The number each player of a season's team wears, by player id. Empty without a team. */
export const useSeasonShirtNumbers = (
  team: SeasonTeamRecord | null | undefined,
): ReadonlyMap<string, number> => {
  const customTeamId = team?.customTeamId ?? "";
  const query = React.useMemo(() => ({ selector: { teamId: customTeamId } }), [customTeamId]);
  const { records, loading } = useStoredRecords<PlayerRecord>("players", query);
  // Without the saved numbers they would be drawn anew, and jump a moment later.
  return React.useMemo(
    () => (team && !loading ? seasonShirtNumbers(team, records) : NO_SHIRT_NUMBERS),
    [team, loading, records],
  );
};
