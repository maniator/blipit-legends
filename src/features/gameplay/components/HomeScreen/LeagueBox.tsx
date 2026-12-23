import * as React from "react";

import type { HomeLeagues } from "@feat/leagues/utils/homeLeagues";
import Icon from "@shared/components/Icon";

import {
  LeagueButtons,
  LeaguePlaceholder,
  LeagueTeaserBox,
  LeagueTeaserSub,
  LeagueTeaserTitle,
  PrimaryBtn,
  SecondaryBtn,
} from "./styles";

export type LeagueBoxProps = {
  /** Undefined while they are being read. */
  leagues?: HomeLeagues;
  /** Called with the season to continue: the one played last. */
  onContinueSeason?: (id: string) => void;
  /** Opens the leagues page, which shows every league. */
  onOpenLeagues?: () => void;
  /** Opens the setup of a new league. */
  onStartLeague?: () => void;
};

/** The home page's league card: a quick way on, and a way to the leagues page. */
const LeagueBox: React.FunctionComponent<LeagueBoxProps> = ({
  leagues,
  onContinueSeason,
  onOpenLeagues,
  onStartLeague,
}) => {
  if (!leagues) {
    // As high as the card of a league, so that the buttons below don't move when it comes.
    return (
      <LeagueTeaserBox data-testid="league-play-teaser" aria-busy="true">
        <LeaguePlaceholder />
      </LeagueTeaserBox>
    );
  }

  const { inPlay, hasPastSeasons } = leagues;
  const current = inPlay.at(0);
  const hasSeveral = inPlay.length > 1;

  // Before the first league, the leagues page is where one starts: a second button to it says nothing.
  const isFirstVisit = !current && !hasPastSeasons;

  return (
    <LeagueTeaserBox data-testid="league-play-teaser">
      <LeagueTeaserTitle>
        <Icon name="trophy" /> {current?.name ?? "League Mode"}
      </LeagueTeaserTitle>
      <LeagueTeaserSub>
        {current
          ? `${hasSeveral && current.hasBeenPlayed ? "Played last · " : ""}${current.progress}`
          : "Start a league, follow the standings, and crown a champion."}
      </LeagueTeaserSub>
      <LeagueButtons>
        {current ? (
          <PrimaryBtn
            onClick={() => onContinueSeason?.(current.id)}
            aria-label={`Continue ${current.name}`}
            data-testid="home-continue-season-button"
          >
            <Icon name="play" /> Continue
          </PrimaryBtn>
        ) : (
          <PrimaryBtn
            onClick={isFirstVisit ? onOpenLeagues : onStartLeague}
            data-testid="home-browse-leagues-button"
          >
            Start a League
          </PrimaryBtn>
        )}
        {!isFirstVisit && (
          <SecondaryBtn onClick={onOpenLeagues} data-testid="home-leagues-button">
            View Leagues{hasSeveral && ` · ${inPlay.length} in play`}
          </SecondaryBtn>
        )}
      </LeagueButtons>
    </LeagueTeaserBox>
  );
};

export default LeagueBox;
