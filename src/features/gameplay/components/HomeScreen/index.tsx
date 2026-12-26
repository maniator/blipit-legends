import * as React from "react";

import InstalledAppOffer from "@blipit/broadcast/components/InstalledAppOffer";
import { HELP_HOME, WHATS_NEW } from "@feat/help/helpAddress";
import RecordingQuestion from "@feat/recording/components/RecordingQuestion";
import { SHOWN_IN_RECORDINGS } from "@feat/recording/masking";
import Icon from "@shared/components/Icon";
import { Shortcut, TitleScreen } from "@shared/components/TitleScreen";
import { Shortcuts } from "@shared/components/TitleScreen/styles";
import UpdateButton from "@shared/components/UpdateButton";
import { sendEvent } from "@shared/utils/analytics";
import { runningVersion } from "@shared/utils/release";
import { ISSUE_FORMS_URL } from "@shared/utils/reportLinks";

import LeagueBox, { type LeagueBoxProps } from "./LeagueBox";
import {
  Actions,
  Artwork,
  Footer,
  FooterLink,
  HomeContainer,
  PrimaryBtn,
  Resume,
  StartLeague,
} from "./styles";

type Props = LeagueBoxProps & {
  onNewGame: () => void;
  onLoadSaves: () => void;
  onManageTeams: () => void;
  /** When provided, shows a "Resume Current Game" button above the other actions. */
  onResumeCurrent?: () => void;
  /** When provided, shows a "How to Play" button. */
  onHelp?: () => void;
  /** When provided, shows a "Career Stats" button. */
  onCareerStats?: () => void;
  onStatsIntro?: () => void;
  /** Opens the contact page. When provided, the menu ends with a report link, which uses it offline. */
  onContact?: () => void;
};

const HomeScreen: React.FunctionComponent<Props> = ({
  onNewGame,
  onLoadSaves,
  onManageTeams,
  onResumeCurrent,
  onHelp,
  onCareerStats,
  onStatsIntro,
  onContact,
  ...leagueBox
}) => {
  const { leagues, onOpenLeagues, onStartLeague } = leagueBox;
  const leagueCount = leagues?.inPlay.length ?? 0;
  const firstVisit = !leagues?.hasPastSeasons && !leagueCount;
  return (
    <HomeContainer data-testid="home-screen">
      <TitleScreen
        presenter="Gumlark presents"
        title={
          <>
            BlipIt <em>Legends</em>
          </>
        }
        name="BlipIt Baseball Legends"
        tagline="Build your roster. Call the shots. Chase the pennant."
        artwork={
          <Artwork>
            <source media="(max-width: 680px)" srcSet="/images/at-bat-phone.webp" />
            <img src="/images/at-bat.webp" alt="" fetchPriority="high" data-testid="home-art" />
          </Artwork>
        }
      >
        <Actions {...SHOWN_IN_RECORDINGS}>
          <PrimaryBtn onClick={onNewGame} data-testid="home-new-game-button">
            <Icon name="play" size={18} /> New Exhibition Game
          </PrimaryBtn>
          <div data-testid="league-play-teaser" aria-busy={!leagues}>
            <StartLeague
              disabled={!leagues}
              onClick={firstVisit ? onOpenLeagues : onStartLeague}
              data-testid="home-browse-leagues-button"
            >
              <Icon name="trophy" size={19} /> Start a League
            </StartLeague>
          </div>
        </Actions>
      </TitleScreen>
      {onResumeCurrent && (
        <Resume
          onClick={onResumeCurrent}
          data-testid="home-resume-current-game-button"
          {...SHOWN_IN_RECORDINGS}
        >
          <Icon name="play" /> Resume Current Game <Icon name="open" size={18} />
        </Resume>
      )}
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
          <FooterLink href="/credits">Credits</FooterLink>
          <FooterLink href="/contact">Contact</FooterLink>
          {onHelp && (
            // A link, so that search engines find the help from here.
            <FooterLink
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
