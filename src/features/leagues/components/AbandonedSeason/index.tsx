import * as React from "react";

import type { SeasonRecord } from "@feat/league/storage/types";
import { useNextSeason } from "@feat/leagues/hooks/useNextSeason";
import { seasonProgressOf } from "@feat/leagues/utils/seasonProgress";
import styled from "styled-components";

type Props = {
  season: SeasonRecord;
  /** Where the page doesn't show the season's name already. */
  isNamed?: boolean;
};

const Note = styled.p`
  margin: 0 0 ${({ theme }) => theme.spacing.lg};
  font-size: ${({ theme }) => theme.fontSizes.body};
  line-height: 1.5;
  color: ${({ theme }) => theme.colors.textBody};
  overflow-wrap: anywhere;
`;

/** Says that an abandoned season is over for good, and that starting over makes a new one. */
const AbandonedSeason: React.FunctionComponent<Props> = ({ season, isNamed = false }) => {
  const { next } = useNextSeason(season);
  const { day, totalDays } = seasonProgressOf(season);
  return (
    <Note data-testid="abandoned-season">
      You abandoned {isNamed ? season.name : "this season"} on day {day} of {totalDays}. Its games
      can&apos;t be played any more.
      {next?.isRestart &&
        ` “${next.action}” begins a new season ${next.number} on day 1, with the same teams.`}
    </Note>
  );
};

export default AbandonedSeason;
