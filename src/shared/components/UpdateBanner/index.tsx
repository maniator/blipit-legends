import * as React from "react";

import { WHATS_NEW } from "@feat/help/helpAddress";
import type { GameMoment } from "@shared/utils/gameMoment";
import { newsIn, type Release } from "@shared/utils/release";
import { useTheme } from "styled-components";

import {
  Actions,
  AllChanges,
  Banner,
  LaterButton,
  Lines,
  Message,
  Note,
  Problem,
  Title,
  UpdateNowButton,
} from "./styles";

interface Props {
  release: Release | null;
  /** What is going on in a game on screen, to say what an update does to it. */
  moment?: GameMoment | null;
  /** The game on screen could not be saved, so it wasn't updated. */
  hasSaveFailed?: boolean;
  /** The player opened it, so the keyboard goes along. */
  takesFocus?: boolean;
  onLater: () => void;
  onUpdate: () => void;
}

const SAME_PITCH = "Your game is saved first and goes on from the same pitch.";
const IN_GAME: Partial<Record<GameMoment, string>> = {
  play: SAME_PITCH,
  break: SAME_PITCH,
  over: "Your game is finished and saved.",
};

/** The room it takes, for the pages and bars that it would cover. */
const HEIGHT = "--update-notice-height";

const titleFor = (version?: string): string =>
  version ? `Version ${version} is ready` : "A new version is ready";

/** What a screen reader says when the notice opens. */
export const updateInWords = (release: Release | null): string => {
  const { version, lines } = newsIn(release);
  return [`${titleFor(version)}.`, ...lines].join(" ");
};

/**
 * Tells of a new version that is ready, with what is new in it. RootLayout decides when, and
 * tells screen readers. It doesn't take the focus when it opens by itself.
 */
const UpdateBanner: React.FunctionComponent<Props> = ({
  release,
  moment = null,
  hasSaveFailed = false,
  takesFocus = false,
  onLater,
  onUpdate,
}) => {
  const { sizes } = useTheme();
  const ref = React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    const banner = ref.current;
    if (!banner) return;
    const { style } = document.documentElement;
    const measure = () => style.setProperty(HEIGHT, `${banner.offsetHeight}px`);
    // Where the window scrolls, moving to a button with the keyboard keeps it clear as well.
    style.scrollPaddingBottom = sizes.bottomRoom;
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(banner);
    return () => {
      observer.disconnect();
      style.removeProperty(HEIGHT);
      style.removeProperty("scroll-padding-bottom");
    };
  }, [sizes]);

  const { version, lines, hasMore } = newsIn(release);
  return (
    <Banner
      ref={ref}
      role="region"
      aria-label="Update"
      onKeyDown={(event) => event.key === "Escape" && onLater()}
      data-testid="update-banner"
    >
      <Message>
        <Title>{titleFor(version)}</Title>
        {lines.length > 0 && (
          <Lines>
            {lines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </Lines>
        )}
        <AllChanges href={WHATS_NEW} target="_blank" rel="noopener">
          {hasMore ? "And more: all changes" : "All changes"}
        </AllChanges>
        <Note>{(moment && IN_GAME[moment]) ?? "You can also update later."}</Note>
        {hasSaveFailed && (
          <Problem role="alert">
            Your game couldn&apos;t be saved, so nothing was updated. Free up some space on your
            device and try again, or finish the game first.
          </Problem>
        )}
      </Message>
      <Actions>
        <LaterButton type="button" onClick={onLater}>
          Later
        </LaterButton>
        <UpdateNowButton type="button" autoFocus={takesFocus} onClick={onUpdate}>
          Update now
        </UpdateNowButton>
      </Actions>
    </Banner>
  );
};

export default UpdateBanner;
