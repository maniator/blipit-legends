import * as React from "react";

import { nextInLine } from "@blipit/league";
import { reportLeagueStarted } from "@feat/league/analytics/leagueReports";
import { playNextSeason } from "@feat/league/storage/leagueStore";
import type { SeasonRecord } from "@feat/league/storage/types";
import { nextSeasonName } from "@feat/league/utils/seasonName";
import { appLog } from "@shared/utils/logger";
import { useNavigate } from "react-router";

import { useStoredRecords } from "./useStoredRecords";

const ALL_SEASONS = { selector: {} };

/**
 * The season that comes after `season` in its league, and how to start and open it. `next` is null
 * when there is none to start, also while a season is being played: there can be only one.
 */
export function useNextSeason(season: Pick<SeasonRecord, "id" | "featureFlags">) {
  const navigate = useNavigate();
  const { records: seasons } = useStoredRecords<SeasonRecord>("seasons", ALL_SEASONS);
  const [starting, setStarting] = React.useState(false);
  const [problem, setProblem] = React.useState<string | null>(null);

  const following = nextInLine(season, seasons);
  // The new season is active before it opens, so the button stays until then.
  const isBusyElsewhere = !starting && seasons.some(({ status }) => status === "active");
  const next =
    following && !isBusyElsewhere
      ? {
          number: following.line.number,
          name: nextSeasonName(following.after.name, following.line.number),
        }
      : null;

  const start = async () => {
    setStarting(true);
    setProblem(null);
    try {
      const started = await playNextSeason(season.id);
      reportLeagueStarted(started, "next");
      navigate(`/leagues/${started.id}`);
    } catch (err) {
      appLog.error("[useNextSeason] could not start the season:", err);
      setProblem(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    }
    setStarting(false);
  };

  return { next, starting, problem, start };
}
