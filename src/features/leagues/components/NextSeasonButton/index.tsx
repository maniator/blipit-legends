import * as React from "react";

import type { SeasonRecord } from "@feat/league/storage/types";
import { useNextSeason } from "@feat/leagues/hooks/useNextSeason";
import Icon from "@shared/components/Icon";

import { PlayButton, Problem } from "./styles";

type Props = { season: Pick<SeasonRecord, "id" | "featureFlags"> };

/** Goes on with the same league. */
const NextSeasonButton: React.FunctionComponent<Props> = ({ season }) => {
  const { next, starting, problem, start } = useNextSeason(season);
  if (!next) return null;

  return (
    <>
      <PlayButton
        type="button"
        onClick={() => void start()}
        disabled={starting}
        data-testid="play-next-season"
      >
        {!starting && <Icon name="play" />}
        {starting ? "Starting…" : `Play season ${next.number}`}
      </PlayButton>
      {problem && <Problem>{problem}</Problem>}
    </>
  );
};

export default NextSeasonButton;
