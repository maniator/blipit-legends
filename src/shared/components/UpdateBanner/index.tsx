import * as React from "react";

import Icon from "@shared/components/Icon";
import type { GameMoment } from "@shared/utils/gameMoment";

import { Actions, Banner, DismissButton, Message, ReloadButton } from "./styles";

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

/**
 * Persistent bottom banner shown when the service worker detects a new app
 * version has been deployed.  Warns the user that continuing without reloading
 * may cause unexpected game behavior, and offers a one-click reload.
 *
 * `onReload` should call `updateServiceWorker(true)` from `useRegisterSW` so
 * the waiting SW receives SKIP_WAITING before the page reloads — ensuring the
 * new assets are served rather than the old cached ones.
 */
const UpdateBanner: React.FunctionComponent<Props> = ({ moment = null, onDismiss, onReload }) => {
  const inGame = moment && IN_GAME[moment];
  return (
    <Banner role="alert" data-testid="update-banner">
      <Message>
        {!inGame && <Icon name="warning" />} A new version of BlipIt Baseball Legends is available.{" "}
        {inGame ??
          "Running an outdated version may cause unexpected game behavior — reload now to update."}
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
