import * as React from "react";

import InstalledAppOffer from "@blipit/broadcast/components/InstalledAppOffer";
import type { GameInWaiting } from "@feat/gameplay/utils/gameToResume";
import { HELP_HOME, WHATS_NEW } from "@feat/help/helpAddress";
import RecordingQuestion from "@feat/recording/components/RecordingQuestion";
import { SHOWN_IN_RECORDINGS } from "@feat/recording/masking";
import Icon from "@shared/components/Icon";
import UpdateButton from "@shared/components/UpdateButton";
import { sendEvent } from "@shared/utils/analytics";
import { runningVersion } from "@shared/utils/release";
import { ISSUE_FORMS_URL } from "@shared/utils/reportLinks";

import LeagueBox, { type LeagueBoxProps } from "./LeagueBox";
import { Attribution, AttributionLink, HomeContainer, HomeLogo, HomeSubtitle, MenuDivider, MenuGroup, PrimaryBtn, QuietLinkBtn, ResumeTeams, SecondaryBtn, SectionLabel, VersionLink, VersionRow } from "./styles"; // prettier-ignore

type Props = LeagueBoxProps & {
  onNewGame: () => void;
  onLoadSaves: () => void;
  onManageTeams: () => void;
  /** When provided, shows a "Resume Current Game" button above the other actions. */
  onResumeCurrent?: () => void;
  /** Which game that is. Without it the button only says that there is one. */
  gameInWaiting?: GameInWaiting | null;
  /** When provided, shows a "How to Play" button. */
  onHelp?: () => void;
  /** When provided, shows a "Career Stats" button. */
  onCareerStats?: () => void;
  /** Opens the contact page. When provided, the menu ends with a report link, which uses it offline. */
  onContact?: () => void;
};

const HomeScreen: React.FunctionComponent<Props> = ({
  onNewGame,
  onLoadSaves,
  onManageTeams,
  onResumeCurrent,
  gameInWaiting,
  onHelp,
  onCareerStats,
  onContact,
  ...leagueBox
}) => (
  <HomeContainer data-testid="home-screen">
    <HomeLogo>
      <img src="/images/logo.svg" width={867} height={722} alt="BlipIt Baseball Legends" />
    </HomeLogo>
    <HomeSubtitle>Self-playing baseball simulator</HomeSubtitle>
    <InstalledAppOffer />

    <LeagueBox {...leagueBox} />

    {/* ── Exhibition & utility section ── */}
    <SectionLabel>Exhibition</SectionLabel>
    <MenuGroup {...SHOWN_IN_RECORDINGS}>
      {onResumeCurrent && (
        <PrimaryBtn onClick={onResumeCurrent} data-testid="home-resume-current-game-button">
          <Icon name="play" />{" "}
          {gameInWaiting?.isLeagueGame ? "Resume League Game" : "Resume Current Game"}
          {gameInWaiting?.teams && <ResumeTeams>{gameInWaiting.teams.join(" at ")}</ResumeTeams>}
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
