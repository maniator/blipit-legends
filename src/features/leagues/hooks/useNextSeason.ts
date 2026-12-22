import * as React from "react";

import { nextInLine, seasonLineOf, seasonsOfSameLeague } from "@blipit/league";
import { playNextSeason } from "@feat/league/storage/leagueStore";
import type { SeasonRecord } from "@feat/league/storage/types";
import { nextSeasonName } from "@feat/league/utils/seasonName";
import { appLog } from "@shared/utils/logger";
import { useNavigate } from "react-router";

import { useStoredRecords } from "./useStoredRecords";

const ALL_SEASONS = { selector: {} };

/**
 * The season that comes after `season` in its league, and how to start and open it. `next` is null
 * when there is none to start, also while the league is playing one.
 */
export function useNextSeason(season: Pick<SeasonRecord, "id" | "featureFlags">) {
  const navigate = useNavigate();
  const { records: seasons } = useStoredRecords<SeasonRecord>("seasons", ALL_SEASONS);
  const [starting, setStarting] = React.useState(false);
  const [problem, setProblem] = React.useState<string | null>(null);

  const following = nextInLine(season, seasons);
  // The new season is active before it opens, so the button stays until then.
  const ofLeague = seasonsOfSameLeague(season, seasons);
  const isPlaying = !starting && ofLeague.some(({ status }) => status === "active");
  let next = null;
  if (following && !isPlaying) {
    const { number } = following.line;
    // An abandoned season leaves its number to a new one, which must not look like going on with it.
    const isRestart = ofLeague.some(
      (other) => other.status === "abandoned" && seasonLineOf(other).number === number,
    );
    next = {
      number,
      name: nextSeasonName(following.after.name, number),
      isRestart,
      action: isRestart ? `Start season ${number} over` : `Play season ${number}`,
    };
  }

  const start = async () => {
    setStarting(true);
    setProblem(null);
    try {
      const { id } = await playNextSeason(season.id);
      navigate(`/leagues/${id}`);
    } catch (err) {
      appLog.error("[useNextSeason] could not start the season:", err);
      setProblem(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    }
    setStarting(false);
  };

  return { next, starting, problem, start };
}
