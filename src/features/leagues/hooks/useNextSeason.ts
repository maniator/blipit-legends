import * as React from "react";

import { nextInLine, seasonsOfSameLeague } from "@blipit/league";
import { reportLeagueStarted } from "@feat/league/analytics/leagueReports";
import { playNextSeason } from "@feat/league/storage/leagueStore";
import type { SeasonRecord } from "@feat/league/storage/types";
import { nextSeasonName } from "@feat/league/utils/seasonName";
import { problemText } from "@feat/space/problemText";
import { appLog } from "@shared/utils/logger";
import { useNavigate } from "react-router";

import { useShortRosters } from "./useShortRosters";
import { useStoredRecords } from "./useStoredRecords";

const ALL_SEASONS = { selector: {} };

/**
 * The season that comes after `season` in its league, and how to start and open it. `next` is null
 * when there is none to start, also while the league is playing one. Render `question` beside what
 * starts it: it asks about teams with too few players.
 */
export function useNextSeason(season: Pick<SeasonRecord, "id" | "featureFlags">) {
  const navigate = useNavigate();
  const { records: seasons } = useStoredRecords<SeasonRecord>("seasons", ALL_SEASONS);
  const [starting, setStarting] = React.useState(false);
  const [problem, setProblem] = React.useState<string | null>(null);
  const { askAboutRosters, question } = useShortRosters();

  const following = nextInLine(season, seasons);
  // The new season is active before it opens, so the button stays until then.
  const isPlaying =
    !starting && seasonsOfSameLeague(season, seasons).some(({ status }) => status === "active");
  let next = null;
  if (following && !isPlaying) {
    const { number } = following.line;
    const { isRestart } = following;
    next = {
      number,
      name: nextSeasonName(following.after.name, number),
      isRestart,
      // Must not look like going on with the season that was abandoned.
      action: isRestart ? `Start season ${number} over` : `Play season ${number}`,
    };
  }

  const start = async () => {
    setStarting(true);
    setProblem(null);
    try {
      const teamIds = following?.after.leagues.flatMap((league) => league.teamIds) ?? [];
      if (await askAboutRosters(teamIds, next?.action ?? "Play")) {
        const started = await playNextSeason(season.id);
        reportLeagueStarted(started, "next");
        navigate(`/leagues/${started.id}`);
      }
    } catch (err) {
      appLog.error("[useNextSeason] could not start the season:", err);
      setProblem(problemText(err, "Something went wrong. Please try again."));
    }
    setStarting(false);
  };

  return { next, starting, problem, start, question };
}
