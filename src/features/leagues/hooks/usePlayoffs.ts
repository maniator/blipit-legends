import * as React from "react";

import { type PlayoffSeries, playoffSeriesOf } from "@blipit/league";
import type { SeasonGameRecord, SeasonRecord } from "@feat/league/storage/types";

import { useStoredRecords } from "./useStoredRecords";

/** The season's playoff series so far, the final last. Empty while there are none. */
export const usePlayoffs = (season: SeasonRecord | null | undefined): PlayoffSeries[] => {
  const seasonId = season?.id ?? "";
  const playoffFormat = season?.playoffFormat ?? null;
  const query = React.useMemo(() => ({ selector: { seasonId } }), [seasonId]);
  const { records } = useStoredRecords<SeasonGameRecord>("seasonGames", query);
  return React.useMemo(() => playoffSeriesOf(records, { playoffFormat }), [records, playoffFormat]);
};
