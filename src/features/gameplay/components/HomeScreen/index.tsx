import * as React from "react";

import InstalledAppOffer from "@feat/broadcast/components/InstalledAppOffer";
import { HELP_HOME, WHATS_NEW } from "@feat/help/helpAddress";
import RecordingQuestion from "@feat/recording/components/RecordingQuestion";
import { SHOWN_IN_RECORDINGS } from "@feat/recording/masking";
import Icon from "@shared/components/Icon";
import UpdateButton from "@shared/components/UpdateButton";
import { sendEvent } from "@shared/utils/analytics";
import { runningVersion } from "@shared/utils/release";
import { ISSUE_FORMS_URL } from "@shared/utils/reportLinks";

import { Attribution, AttributionLink, HomeContainer, HomeLogo, HomeSubtitle, LeagueTeaserBox, LeagueTeaserSub, LeagueTeaserTitle, MenuDivider, MenuGroup, PrimaryBtn, QuietLinkBtn, SecondaryBtn, SectionLabel, VersionLink, VersionRow } from "./styles"; // prettier-ignore

type Props = {
  onNewGame: () => void;
  onLoadSaves: () => void;
  onManageTeams: () => void;
  /** When provided, shows a "Resume Current Game" button above the other actions. */
  onResumeCurrent?: () => void;
  /** When provided, shows a "How to Play" button. */
  onHelp?: () => void;
  /** When provided, shows a "Career Stats" button. */
  onCareerStats?: () => void;
  /** Opens the contact page. When provided, the menu ends with a report link, which uses it offline. */
  onContact?: () => void;
  /** Seasons being played, with a label such as "Spring 2026 · day 3 / 14". Replace the teaser. */
  leaguesInPlay?: readonly { id: string; label: string }[];
  /** Called with the season to continue, when it is the only one. */
  onContinueSeason?: (id: string) => void;
  /** Opens the leagues page, which shows every league in play. */
  onStartLeague?: () => void;
};

const HomeScreen: React.FunctionComponent<Props> = ({
  onNewGame,
  onLoadSaves,
  onManageTeams,
  onResumeCurrent,
  onHelp,
  onCareerStats,
  onContact,
  leaguesInPlay = [],
  onContinueSeason,
  onStartLeague,
}) => (
  <HomeContainer data-testid="home-screen">
    <HomeLogo>
      <img src="/images/logo.svg" width={867} height={722} alt="BlipIt Baseball Legends" />
    </HomeLogo>
    <HomeSubtitle>Self-playing baseball simulator</HomeSubtitle>
    <InstalledAppOffer />

    {/* ── League Mode — hero section ── */}
    {leaguesInPlay.length > 1 && onStartLeague ? (
      <LeagueTeaserBox data-testid="league-play-teaser">
        <LeagueTeaserTitle>
          <Icon name="trophy" /> {leaguesInPlay.length} Leagues in Play
        </LeagueTeaserTitle>
        {leaguesInPlay.map(({ id, label }) => (
          <LeagueTeaserSub key={id}>{label}</LeagueTeaserSub>
        ))}
        <PrimaryBtn
          onClick={onStartLeague}
          data-testid="home-leagues-in-play-button"
          style={{ marginTop: "8px" }}
        >
          See your leagues
        </PrimaryBtn>
      </LeagueTeaserBox>
    ) : leaguesInPlay.length > 0 && onContinueSeason ? (
      <LeagueTeaserBox data-testid="league-play-teaser">
        <LeagueTeaserTitle>
          <Icon name="trophy" /> Continue Season
        </LeagueTeaserTitle>
        <LeagueTeaserSub>{leaguesInPlay[0].label}</LeagueTeaserSub>
        <PrimaryBtn
          onClick={() => onContinueSeason(leaguesInPlay[0].id)}
          data-testid="home-continue-season-button"
          style={{ marginTop: "8px" }}
        >
          Continue
        </PrimaryBtn>
      </LeagueTeaserBox>
    ) : (
      <LeagueTeaserBox data-testid="league-play-teaser">
        <LeagueTeaserTitle>
          <Icon name="trophy" /> League Mode
        </LeagueTeaserTitle>
        {onStartLeague != null ? (
          <>
            <LeagueTeaserSub>
              Start a league, follow the standings, and crown a champion.
            </LeagueTeaserSub>
            <PrimaryBtn
              onClick={onStartLeague}
              data-testid="home-browse-leagues-button"
              style={{ marginTop: "8px" }}
            >
              Start a League
            </PrimaryBtn>
          </>
        ) : (
          <LeagueTeaserSub>
            Season schedules, standings, and playoffs are on the roadmap.
          </LeagueTeaserSub>
        )}
      </LeagueTeaserBox>
    )}

    {/* ── Exhibition & utility section ── */}
    <SectionLabel>Exhibition</SectionLabel>
    <MenuGroup {...SHOWN_IN_RECORDINGS}>
      {onResumeCurrent && (
        <PrimaryBtn onClick={onResumeCurrent} data-testid="home-resume-current-game-button">
          <Icon name="play" /> Resume Current Game
        </PrimaryBtn>
      )}
      <SecondaryBtn onClick={onNewGame} data-testid="home-new-game-button">
        <Icon name="ball" /> New Exhibition Game
      </SecondaryBtn>
      <SecondaryBtn onClick={onLoadSaves} data-testid="home-load-saves-button">
        <Icon name="saves" /> Load Saved Game
      </SecondaryBtn>
      {onCareerStats && (
        <SecondaryBtn onClick={onCareerStats} data-testid="home-career-stats-button">
          <Icon name="stats" /> Career Stats
        </SecondaryBtn>
      )}
      <SecondaryBtn onClick={onManageTeams} data-testid="home-manage-teams-button">
        <Icon name="teams" /> Manage Teams
      </SecondaryBtn>
      {onHelp && (
        // A link, so that search engines find the help from here.
        <QuietLinkBtn
          href={HELP_HOME}
          onClick={(event) => {
            // The browser opens a new tab or window by itself.
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            onHelp();
          }}
          data-testid="home-help-button"
        >
          <Icon name="help" /> How to Play
        </QuietLinkBtn>
      )}
      {onContact && (
        <>
          <MenuDivider />
          <QuietLinkBtn
            href={ISSUE_FORMS_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(event) => {
              if (navigator.onLine) return;
              // GitHub can't open, but the contact page can.
              event.preventDefault();
              onContact();
            }}
            data-testid="home-report-link"
          >
            <Icon name="contact" /> Report a bug or idea
          </QuietLinkBtn>
        </>
      )}
    </MenuGroup>

    <Attribution>
      <AttributionLink
        href="https://gumlark.com/?utm_source=blipit"
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => sendEvent("link_clicked", { link: "gumlark" })}
        data-testid="home-studio-link"
      >
        A Gumlark game
      </AttributionLink>
    </Attribution>
    <VersionRow>
      <VersionLink href={WHATS_NEW} data-testid="home-version" {...SHOWN_IN_RECORDINGS}>
        Version {runningVersion()}
      </VersionLink>
      <UpdateButton />
    </VersionRow>
    <RecordingQuestion />
  </HomeContainer>
);

export default HomeScreen;
