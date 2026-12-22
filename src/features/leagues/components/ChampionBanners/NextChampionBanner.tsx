import * as React from "react";

import type { SeasonRecord } from "@feat/league/storage/types";
import { Problem } from "@feat/leagues/components/NextSeasonButton/styles";
import { useNextSeason } from "@feat/leagues/hooks/useNextSeason";
import Icon from "@shared/components/Icon";

import { BannerDate, BannerSeason, EmptyBanner, NextBannerButton, ProblemRow } from "./styles";

type Props = {
  season: Pick<SeasonRecord, "id" | "featureFlags">;
  /** Whether the banners are of several leagues, so that it has to say which one plays on. */
  namesLeague: boolean;
};

/** The empty spot in the rafters: starts the league's next season. */
const NextChampionBanner: React.FunctionComponent<Props> = ({ season, namesLeague }) => {
  const { next, starting, problem, start } = useNextSeason(season);
  if (!next) return null;

  return (
    <>
      <li>
        <NextBannerButton
          type="button"
          onClick={() => void start()}
          disabled={starting}
          data-testid="next-champion-banner"
        >
          <EmptyBanner>
            <Icon name="play" size={26} />
            Who’s next?
          </EmptyBanner>
          <BannerSeason as="span">
            {starting ? "Starting…" : `Play season ${next.number}`}
          </BannerSeason>
          {namesLeague && <BannerDate as="span">{next.name}</BannerDate>}
        </NextBannerButton>
      </li>
      {problem && (
        <ProblemRow>
          <Problem>{problem}</Problem>
        </ProblemRow>
      )}
    </>
  );
};

export default NextChampionBanner;
