import * as React from "react";

import { nextInLine } from "@blipit/league";
import { playNextSeason } from "@feat/league/storage/leagueStore";
import type { SeasonRecord } from "@feat/league/storage/types";
import { useStoredRecords } from "@feat/leagues/hooks/useStoredRecords";
import Icon from "@shared/components/Icon";
import { appLog } from "@shared/utils/logger";
import { useNavigate } from "react-router";

import { PlayButton, Problem } from "./styles";

const ALL_SEASONS = { selector: {} };

type Props = { season: Pick<SeasonRecord, "id" | "featureFlags"> };

/** Goes on with the same league. Nothing while a season is being played: there can be only one. */
const NextSeasonButton: React.FunctionComponent<Props> = ({ season }) => {
  const navigate = useNavigate();
  const { records: seasons } = useStoredRecords<SeasonRecord>("seasons", ALL_SEASONS);
  const [starting, setStarting] = React.useState(false);
  const [problem, setProblem] = React.useState<string | null>(null);

  const next = nextInLine(season, seasons);
  // The new season is active before it opens, so the button stays until then.
  const isBusyElsewhere = !starting && seasons.some(({ status }) => status === "active");
  if (!next || isBusyElsewhere) return null;

  const start = async () => {
    setStarting(true);
    setProblem(null);
    try {
      const { id } = await playNextSeason(season.id);
      navigate(`/leagues/${id}`);
    } catch (err) {
      appLog.error("[NextSeasonButton] could not start the season:", err);
      setProblem(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    }
    setStarting(false);
  };

  return (
    <>
      <PlayButton
        type="button"
        onClick={() => void start()}
        disabled={starting}
        data-testid="play-next-season"
      >
        {!starting && <Icon name="play" />}
        {starting ? "Starting…" : `Play season ${next.line.number}`}
      </PlayButton>
      {problem && <Problem>{problem}</Problem>}
    </>
  );
};

export default NextSeasonButton;
