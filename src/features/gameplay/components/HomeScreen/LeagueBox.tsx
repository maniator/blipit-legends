import * as React from "react";

import type { HomeLeagues } from "@feat/leagues/utils/homeLeagues";
import Icon from "@shared/components/Icon";

import {
  AllLeaguesBtn,
  FirstLeagueRowBtn,
  LeagueButtons,
  LeaguePlaceholder,
  LeagueRowBtn,
  LeagueRowDay,
  LeagueRowName,
  LeagueRows,
  LeagueRowText,
  LeagueTeaserBox,
  LeagueTeaserSub,
  LeagueTeaserTitle,
  PrimaryBtn,
  SecondaryBtn,
} from "./styles";

export type LeagueBoxProps = {
  /** Undefined while they are being read. */
  leagues?: HomeLeagues;
  /** Called with the season to go on with. */
  onContinueSeason?: (id: string) => void;
  /** Opens the leagues page, which shows every league. */
  onOpenLeagues?: () => void;
  /** Opens the setup of a new league. */
  onStartLeague?: () => void;
};

/** More of them would push the rest of the menu off a phone. */
const ROWS = 3;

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

  if (inPlay.length > 1) {
    // Each by its name: with several, a "Continue" doesn't say which one it goes on with.
    return (
      <LeagueTeaserBox data-testid="league-play-teaser">
        <LeagueTeaserTitle>
          <Icon name="trophy" /> Your Leagues
        </LeagueTeaserTitle>
        <LeagueRows>
          {inPlay.slice(0, ROWS).map(({ id, name, progress }, i) => {
            const RowBtn = i === 0 ? FirstLeagueRowBtn : LeagueRowBtn;
            return (
              <li key={id}>
                <RowBtn onClick={() => onContinueSeason?.(id)} data-testid="home-league-row">
                  <LeagueRowText>
                    <LeagueRowName>{name}</LeagueRowName> <LeagueRowDay>{progress}</LeagueRowDay>
                  </LeagueRowText>
                  <Icon name="open" size={20} />
                </RowBtn>
              </li>
            );
          })}
          <li>
            <AllLeaguesBtn onClick={onOpenLeagues} data-testid="home-leagues-button">
              View Leagues{inPlay.length > ROWS && ` · ${inPlay.length} in play`}
            </AllLeaguesBtn>
          </li>
        </LeagueRows>
      </LeagueTeaserBox>
    );
  }

  // Before the first league, the leagues page is where one starts: a second button to it says nothing.
  const isFirstVisit = !current && !hasPastSeasons;

  return (
    <LeagueTeaserBox data-testid="league-play-teaser">
      <LeagueTeaserTitle>
        <Icon name="trophy" /> {current?.name ?? "League Mode"}
      </LeagueTeaserTitle>
      <LeagueTeaserSub>
        {current?.progress ?? "Start a league, follow the standings, and crown a champion."}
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
            View Leagues
          </SecondaryBtn>
        )}
      </LeagueButtons>
    </LeagueTeaserBox>
  );
};

export default LeagueBox;
