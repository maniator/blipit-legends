import * as React from "react";

import InstalledAppOffer from "@feat/broadcast/components/InstalledAppOffer";
import { ISSUE_FORMS_URL } from "@shared/utils/reportLinks";

import { Attribution, AttributionLink, GhostLink, HomeContainer, HomeLogo, HomeSubtitle, LeagueTeaserBox, LeagueTeaserSub, LeagueTeaserTitle, MenuDivider, MenuGroup, PrimaryBtn, QuietTextBtn, SecondaryBtn, SecondaryQuietBtn, SectionLabel } from "./styles"; // prettier-ignore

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
  /** Opens the contact page, for reports by email. When provided, the menu ends with report links. */
  onContact?: () => void;
  /** Active season ID — when set, shows a Continue banner instead of the teaser. */
  activeSeasonId?: string | null;
  /** Full label e.g. "Spring 2026 · day 3 / 14" */
  activeSeasonLabel?: string | null;
  /** Called when user clicks Continue on the league banner. */
  onContinueSeason?: () => void;
  /** Called when user clicks "Browse Leagues" in the idle league teaser. */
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
  activeSeasonId,
  activeSeasonLabel,
  onContinueSeason,
  onStartLeague,
}) => (
  <HomeContainer data-testid="home-screen">
    <HomeLogo>
      <img
        src="/images/blipit-512.png"
        srcSet="/images/blipit-192.png 192w, /images/blipit-512.png 512w"
        sizes="(max-width: 768px) 110px, 200px"
        alt="BlipIt Baseball Legends"
      />
    </HomeLogo>
    <HomeSubtitle>Self-playing baseball simulator</HomeSubtitle>
    <InstalledAppOffer />

    {/* ── League Mode — hero section ── */}
    {activeSeasonId != null && onContinueSeason != null ? (
      <LeagueTeaserBox data-testid="league-play-teaser">
        <LeagueTeaserTitle>
          <span aria-hidden="true">🏆</span> Continue Season
        </LeagueTeaserTitle>
        <LeagueTeaserSub>{activeSeasonLabel}</LeagueTeaserSub>
        <PrimaryBtn
          onClick={onContinueSeason}
          data-testid="home-continue-season-button"
          style={{ marginTop: "8px" }}
        >
          Continue
        </PrimaryBtn>
      </LeagueTeaserBox>
    ) : (
      <LeagueTeaserBox data-testid="league-play-teaser">
        <LeagueTeaserTitle>
          <span aria-hidden="true">🏆</span> League Mode
        </LeagueTeaserTitle>
        {onStartLeague != null ? (
          <>
            <LeagueTeaserSub>
              Create a season, track standings, and crown a champion.
            </LeagueTeaserSub>
            <PrimaryBtn
              onClick={onStartLeague}
              data-testid="home-browse-leagues-button"
              style={{ marginTop: "8px" }}
            >
              Start a Season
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
    <MenuGroup>
      {onResumeCurrent && (
        <PrimaryBtn onClick={onResumeCurrent} data-testid="home-resume-current-game-button">
          ▶ Resume Current Game
        </PrimaryBtn>
      )}
      <SecondaryBtn onClick={onNewGame} data-testid="home-new-game-button">
        New Exhibition Game
      </SecondaryBtn>
      <SecondaryBtn onClick={onLoadSaves} data-testid="home-load-saves-button">
        Load Saved Game
      </SecondaryBtn>
      {onCareerStats && (
        <SecondaryBtn onClick={onCareerStats} data-testid="home-career-stats-button">
          Career Stats
        </SecondaryBtn>
      )}
      <SecondaryBtn onClick={onManageTeams} data-testid="home-manage-teams-button">
        Manage Teams
      </SecondaryBtn>
      {onHelp && (
        <SecondaryQuietBtn onClick={onHelp} data-testid="home-help-button">
          How to Play
        </SecondaryQuietBtn>
      )}
      {onContact && (
        <>
          <MenuDivider />
          <GhostLink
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
            Report a bug or idea
          </GhostLink>
          <QuietTextBtn onClick={onContact} data-testid="home-contact-button">
            No GitHub account? Email me
          </QuietTextBtn>
        </>
      )}
    </MenuGroup>

    <Attribution>
      Created by <AttributionLink href="https://naftali.dev">naftali.dev</AttributionLink>
    </Attribution>
  </HomeContainer>
);

export default HomeScreen;
