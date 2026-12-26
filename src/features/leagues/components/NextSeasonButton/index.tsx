import * as React from "react";

import type { SeasonRecord } from "@feat/league/storage/types";
import { useNextSeason } from "@feat/leagues/hooks/useNextSeason";
import Icon from "@shared/components/Icon";

import { PlayButton, Problem, QuietPlayButton } from "./styles";

type Props = {
  season: Pick<SeasonRecord, "id" | "featureFlags">;
  /** For one of several leagues in a list, which then also needs the league's name. */
  isQuiet?: boolean;
};

/** Goes on with the same league. */
const NextSeasonButton: React.FunctionComponent<Props> = ({ season, isQuiet = false }) => {
  const { next, starting, problem, start, question } = useNextSeason(season);
  if (!next) return null;
  const Button = isQuiet ? QuietPlayButton : PlayButton;

  return (
    <>
      <Button
        type="button"
        onClick={() => void start()}
        disabled={starting}
        aria-label={isQuiet && !starting ? `${next.action}: ${next.name}` : undefined}
        data-testid="play-next-season"
      >
        {!starting && <Icon name="play" />}
        {starting ? "Starting…" : next.action}
      </Button>
      {problem && <Problem>{problem}</Problem>}
      {question}
    </>
  );
};

export default NextSeasonButton;
