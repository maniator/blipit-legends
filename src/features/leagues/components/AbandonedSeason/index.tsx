import * as React from "react";

import { getTotalGameDays, hasPlayoffs } from "@blipit/league";
import type { SeasonRecord } from "@feat/league/storage/types";
import { useNextSeason } from "@feat/leagues/hooks/useNextSeason";
import { playoffsWord } from "@feat/leagues/utils/playoffNames";

import { Heading, Note, Panel } from "./styles";

type Props = {
  season: SeasonRecord;
  /** Where the page doesn't show the season's name already. */
  isNamed?: boolean;
  /** What to do next. */
  children: React.ReactNode;
};

/** Says that an abandoned season is over for good, and that starting over makes a new one. */
const AbandonedSeason: React.FunctionComponent<Props> = ({ season, isNamed = false, children }) => {
  const { next } = useNextSeason(season);
  const { preset, seasonLength, currentGameDay } = season;
  const totalDays = getTotalGameDays(preset, seasonLength);
  const when =
    currentGameDay >= totalDays && hasPlayoffs(season)
      ? `during the ${playoffsWord(season)}`
      : `on day ${Math.min(currentGameDay + 1, totalDays)} of ${totalDays}`;
  return (
    <Panel data-testid="abandoned-season">
      {isNamed && <Heading>{season.name}</Heading>}
      <Note>
        You abandoned this season {when}. Its games can&apos;t be played any more.
        {next?.isRestart &&
          ` “${next.action}” begins a new season ${next.number} on day 1, with the same teams.`}
      </Note>
      {children}
    </Panel>
  );
};

export default AbandonedSeason;
