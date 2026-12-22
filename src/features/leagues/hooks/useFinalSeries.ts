import * as React from "react";

import { type FinalSeries, finalSeriesOf } from "@blipit/league";
import type { SeasonGameRecord } from "@feat/league/storage/types";

import { useStoredRecords } from "./useStoredRecords";

/** How the season's final stands, or null while there is none. */
export const useFinalSeries = (seasonId: string): FinalSeries | null => {
  const query = React.useMemo(() => ({ selector: { seasonId } }), [seasonId]);
  const { records } = useStoredRecords<SeasonGameRecord>("seasonGames", query);
  return React.useMemo(() => finalSeriesOf(records), [records]);
};
