import * as React from "react";

import { finalSeriesOf, type PlayoffSeries } from "@blipit/league";
import type { SeasonGameRecord, SeasonRecord } from "@feat/league/storage/types";

import { useStoredRecords } from "./useStoredRecords";

/** How the season's final stands, or null while there is none. */
export const useFinalSeries = (season: SeasonRecord | null | undefined): PlayoffSeries | null => {
  const seasonId = season?.id ?? "";
  const playoffFormat = season?.playoffFormat ?? null;
  const query = React.useMemo(() => ({ selector: { seasonId } }), [seasonId]);
  const { records } = useStoredRecords<SeasonGameRecord>("seasonGames", query);
  return React.useMemo(() => finalSeriesOf(records, { playoffFormat }), [records, playoffFormat]);
};
