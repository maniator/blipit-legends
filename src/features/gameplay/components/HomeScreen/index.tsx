import * as React from "react";

import InstalledAppOffer from "@blipit/broadcast/components/InstalledAppOffer";
import NameStamp from "@feat/gameplay/components/NameStamp";
import { HELP_HOME, WHATS_NEW } from "@feat/help/helpAddress";
import RecordingQuestion from "@feat/recording/components/RecordingQuestion";
import { SHOWN_IN_RECORDINGS } from "@feat/recording/masking";
import Icon from "@shared/components/Icon";
import { Shortcut, TitleScreen } from "@shared/components/TitleScreen";
import { Shortcuts } from "@shared/components/TitleScreen/styles";
import UpdateButton from "@shared/components/UpdateButton";
import { sendEvent } from "@shared/utils/analytics";
import { stackedTitle } from "@shared/utils/mediaQueries";
import { runningVersion } from "@shared/utils/release";
import { ISSUE_FORMS_URL } from "@shared/utils/reportLinks";

import GamesInProgress, { type ResumeProps } from "./GamesInProgress";
import LeagueBox, { type LeagueBoxProps } from "./LeagueBox";
import {
  Actions,
  Artwork,
  Footer,
  FooterLink,
  HomeContainer,
  PrimaryBtn,
  SecondaryBtn,
} from "./styles";

type Props = LeagueBoxProps &
  ResumeProps & {
    onNewGame: () => void;
    onLoadSaves: () => void;
    onManageTeams: () => void;
    /** When provided, shows a "How to Play" button. */
    onHelp?: () => void;
    /** When provided, shows a "Career Stats" button. */
    onCareerStats?: () => void;
    onCredits?: () => void;
    onStatsIntro?: () => void;
    /** Opens the contact page. When provided, the menu ends with a report link, which uses it offline. */
    onContact?: () => void;
  };

const follow = (action?: () => void) => (event: React.MouseEvent<HTMLAnchorElement>) => {
  if (!action || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  action();
};

const HomeScreen: React.FunctionComponent<Props> = ({
  onNewGame,
  onLoadSaves,
  onManageTeams,
  onResumeCurrent,
  onResumeLeagueGame,
  onLoadSave,
  onHelp,
  onCareerStats,
  onStatsIntro,
  onCredits,
  onContact,
  ...leagueBox
}) => {
  const { leagues, onOpenLeagues, onStartLeague } = leagueBox;
  const leagueCount = leagues?.inPlay.length ?? 0;
  const solo = leagueCount === 1 ? leagues?.inPlay[0] : undefined;
  const start = leagues?.hasPastSeasons ? onStartLeague : onOpenLeagues;
  return (
    <HomeContainer data-testid="home-screen">
      <TitleScreen
        presenter="Gumlark presents"
        title={<NameStamp $large />}
        name="BlipIt Baseball Legends"
        tagline="Build your roster. Call the shots. Chase the pennant."
        artwork={
          <Artwork>
            <source media={stackedTitle} srcSet="/images/at-bat-phone.webp" />
            <img src="/images/at-bat.webp" alt="" fetchPriority="high" data-testid="home-art" />
          </Artwork>
        }
      >
        <Actions>
          <div data-testid="league-play-teaser" aria-busy={!leagues}>
            {solo ? (
              <PrimaryBtn
                data-testid="home-continue-season-button"
                aria-label={`Continue ${solo.name}`}
                onClick={() => leagueBox.onContinueSeason?.(solo.id)}
              >
                <Icon name="trophy" size={21} />
                <span>
                  Continue {solo.name} <small>{solo.progress}</small>
                </span>
              </PrimaryBtn>
            ) : (
              <PrimaryBtn
                disabled={!leagues}
                onClick={leagueCount ? onOpenLeagues : start}
                data-testid="home-browse-leagues-button"
                {...SHOWN_IN_RECORDINGS}
              >
                <Icon name="trophy" size={20} />
                {leagueCount ? `Your Leagues (${leagueCount})` : "Start a League"}
              </PrimaryBtn>
            )}
          </div>
          <SecondaryBtn
            onClick={onNewGame}
            data-testid="home-new-game-button"
            {...SHOWN_IN_RECORDINGS}
          >
            New Exhibition Game
          </SecondaryBtn>
        </Actions>
      </TitleScreen>
      <GamesInProgress
        leagues={leagues}
        onResumeCurrent={onResumeCurrent}
        onResumeLeagueGame={onResumeLeagueGame}
        onLoadSave={onLoadSave}
      />
      <LeagueBox {...leagueBox} />
      <Shortcuts {...SHOWN_IN_RECORDINGS}>
        <Shortcut
          name="Leagues"
          icon={<Icon name="trophy" size={26} />}
          detail={leagueCount ? `${leagueCount} in play` : "Seasons & playoffs"}
          onClick={onOpenLeagues}
          testId="home-leagues-button"
        />
        <Shortcut
          name="Teams"
          icon={<Icon name="teams" size={26} />}
          detail="Rosters & uniforms"
          onClick={onManageTeams}
          testId="home-manage-teams-button"
        />
        <Shortcut
          name="Saves"
          icon={<Icon name="saves" size={24} />}
          detail="Load saved games"
          onClick={onLoadSaves}
          testId="home-load-saves-button"
        />
        <Shortcut
          name="Career Stats"
          icon={<Icon name="stats" size={25} />}
          detail={onCareerStats ? "Records & leaders" : "After a full game"}
          onClick={onCareerStats ?? onStatsIntro}
          testId={onCareerStats ? "home-career-stats-button" : "home-stats-intro"}
        />
      </Shortcuts>
      <InstalledAppOffer />
      <Footer {...SHOWN_IN_RECORDINGS}>
        <div>
          <FooterLink
            href="https://gumlark.com/?utm_source=blipit"
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => sendEvent("link_clicked", { link: "gumlark" })}
            data-testid="home-studio-link"
          >
            A Gumlark game
          </FooterLink>
          <FooterLink href={WHATS_NEW} data-testid="home-version">
            Version {runningVersion()}
          </FooterLink>
          <UpdateButton />
        </div>
        <div>
          <FooterLink href="/credits" onClick={follow(onCredits)}>
            Credits
          </FooterLink>
          <FooterLink href="/contact" onClick={follow(onContact)}>
            Contact
          </FooterLink>
          {onHelp && (
            // A link, so that search engines find the help from here.
            <FooterLink href={HELP_HOME} onClick={follow(onHelp)} data-testid="home-help-button">
              <Icon name="help" /> How to Play
            </FooterLink>
          )}
          {onContact && (
            <FooterLink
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
            </FooterLink>
          )}
        </div>
      </Footer>
      <RecordingQuestion />
    </HomeContainer>
  );
};

export default HomeScreen;
