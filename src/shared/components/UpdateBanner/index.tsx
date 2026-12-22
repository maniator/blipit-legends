import * as React from "react";

import Icon from "@shared/components/Icon";
import type { GameMoment } from "@shared/utils/gameMoment";
import { newestRelease, type Release } from "@shared/utils/release";

import { Actions, Banner, DismissButton, Message, News, ReloadButton } from "./styles";

interface Props {
  /** What is going on in a game on screen, to say what a reload does to it. */
  moment?: GameMoment | null;
  onDismiss: () => void;
  onReload: () => void;
}

const IN_GAME: Partial<Record<GameMoment, string>> = {
  play: "Reload when you like: your game goes on from the same pitch.",
  break: "Reload when you like: your game goes on from the same pitch.",
  over: "Reload when you like: your game is finished and saved.",
};

/** The first lines of a release are its biggest changes. The changelog has the rest. */
const MOST_NEWS = 3;

/**
 * Persistent bottom banner shown when the service worker detects a new app
 * version has been deployed.  Warns the user that continuing without reloading
 * may cause unexpected game behavior, and offers a one-click reload.  When the
 * new release says what is new in it, that is shown instead of the warning.
 *
 * `onReload` should call `updateServiceWorker(true)` from `useRegisterSW` so
 * the waiting SW receives SKIP_WAITING before the page reloads — ensuring the
 * new assets are served rather than the old cached ones.
 */
const UpdateBanner: React.FunctionComponent<Props> = ({ moment = null, onDismiss, onReload }) => {
  const inGame = moment && IN_GAME[moment];
  const [release, setRelease] = React.useState<Release | null>(null);
  React.useEffect(() => {
    let isOpen = true;
    void newestRelease().then((found) => isOpen && setRelease(found));
    return () => {
      isOpen = false;
    };
  }, []);
  const news = release?.notes.slice(0, MOST_NEWS) ?? [];
  return (
    <Banner role="alert" data-testid="update-banner">
      <Message>
        {news.length > 0 ? (
          <>
            <strong>BlipIt {release?.version} is here.</strong> {inGame ?? "Reload to get it."}
            <News>
              {news.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </News>
          </>
        ) : (
          <>
            {!inGame && <Icon name="warning" />} A new version of BlipIt Baseball Legends is
            available.{" "}
            {inGame ??
              "Running an outdated version may cause unexpected game behavior — reload now to update."}
          </>
        )}
      </Message>
      <Actions>
        <ReloadButton onClick={onReload}>
          <Icon name="replay" /> Reload app
        </ReloadButton>
        <DismissButton onClick={onDismiss} aria-label="Dismiss update notice">
          <Icon name="close" />
        </DismissButton>
      </Actions>
    </Banner>
  );
};

export default UpdateBanner;
