import * as React from "react";
import { flushSync } from "react-dom";

import DataUpgradeFailed from "@feat/gameplay/components/DataUpgradeFailed";
import { ErrorBoundary } from "@feat/gameplay/components/Game/ErrorBoundary";
import FreeSpaceDialog from "@feat/space/components/FreeSpaceDialog";
import SpaceNotice from "@feat/space/components/SpaceNotice";
import { isFreeSpaceOpen, setFreeSpaceOpen, subscribeToFreeSpace } from "@feat/space/freeSpace";
import { useUnsaved } from "@feat/space/useUnsaved";
import UpdateBanner, { updateInWords } from "@shared/components/UpdateBanner";
import { UPDATE_BUTTON_ID } from "@shared/components/UpdateButton";
import { OpenUpdateNotice } from "@shared/components/UpdateButton/context";
import { useSeedDemoTeams } from "@shared/hooks/useSeedDemoTeams";
import { useServiceWorkerUpdate } from "@shared/hooks/useServiceWorkerUpdate";
import { getGameMoment, subscribeToGameMoment } from "@shared/utils/gameMoment";
import { isGamePath } from "@shared/utils/gamePath";
import { askToKeepGame } from "@shared/utils/keepGame";
import { Outlet, useLocation } from "react-router";

import { getDbUpgradeError, subscribeToDbUpgradeError } from "@storage/db";

import { SrOnly } from "./styles";

/**
 * Thin root layout that wraps all routes with the application's ErrorBoundary
 * and renders the matched child route via <Outlet />.
 *
 * Also tells of a new version (`useServiceWorkerUpdate`): a notice once per version, and after
 * "Later" an `UpdateButton` on every screen. During a game the notice waits for a break
 * (`useTellGameMoment`), and once shown it only steps aside for a manager decision.
 *
 * When the device is full, `SpaceNotice` says what could not be saved (`@storage/deviceSpace`).
 *
 * When the stored data can't be upgraded, `DataUpgradeFailed` replaces every route but the
 * contact page. (Help and Credits don't open the database, so the failure isn't known there.)
 */
const RootLayout: React.FunctionComponent = () => {
  const update = useServiceWorkerUpdate();
  const { isWaiting, isNoticeOpen, release, openNotice, closeNotice, updateNow } = update;
  useSeedDemoTeams();
  const upgradeError = React.useSyncExternalStore(subscribeToDbUpgradeError, getDbUpgradeError);
  // The contact page needs no data, and it is where the problem gets reported.
  const { pathname } = useLocation();
  const isContactRoute = pathname === "/contact";
  const moment = React.useSyncExternalStore(subscribeToGameMoment, getGameMoment);
  // Until the game says what is going on, it may be in the middle of a half-inning.
  const noticeHeld =
    moment === null
      ? isGamePath(pathname)
      : moment === "opening" || moment === "play" || moment === "decision";
  const [noticeShown, setNoticeShown] = React.useState(false);
  // Asked for by the player, so it doesn't wait for the game.
  const [wasAsked, setWasAsked] = React.useState(false);
  // The keyboard goes along once, not again when the notice comes back after a decision.
  const [takesFocus, setTakesFocus] = React.useState(false);
  if (takesFocus && moment === "decision") setTakesFocus(false);
  const [hasSaveFailed, setHasSaveFailed] = React.useState(false);
  if (noticeShown !== isNoticeOpen && (!isNoticeOpen || !noticeHeld || wasAsked)) {
    setNoticeShown(isNoticeOpen);
  }

  const handleOpen = React.useCallback(() => {
    setWasAsked(true);
    setTakesFocus(true);
    openNotice();
  }, [openNotice]);
  const handleLater = () => {
    flushSync(() => {
      setWasAsked(false);
      setHasSaveFailed(false);
      closeNotice();
    });
    // The button that was pressed is gone, and this one leads back to it.
    document.getElementById(UPDATE_BUTTON_ID)?.focus({ preventScroll: true });
  };
  const handleUpdate = async () => {
    const isKept = await askToKeepGame();
    setHasSaveFailed(!isKept);
    if (isKept) updateNow();
  };

  const unsaved = useUnsaved();
  // The game screen says it itself, clear of its controls. Some game pages need the database first.
  const tellsOfSpace =
    unsaved.length > 0 && (!isGamePath(pathname) || (unsaved.includes("open") && moment === null));
  const freeingSpace = React.useSyncExternalStore(subscribeToFreeSpace, isFreeSpaceOpen);

  // What could not be saved comes first, unless the player asks for the update.
  const isNoticeInView = noticeShown && moment !== "decision" && (!tellsOfSpace || wasAsked);
  // The notice doesn't show during a decision, so neither does the button that opens it.
  const hasButton =
    isWaiting && !isNoticeInView && moment !== "decision" && (!isNoticeOpen || tellsOfSpace);

  return (
    <ErrorBoundary>
      <OpenUpdateNotice.Provider value={hasButton ? handleOpen : null}>
        {upgradeError && !isContactRoute ? (
          <DataUpgradeFailed error={upgradeError} onUpdate={updateNow} />
        ) : (
          <Outlet />
        )}
      </OpenUpdateNotice.Provider>
      {/* Always there, because screen readers only read what changes in it. */}
      <SrOnly role="status">{noticeShown && !wasAsked && updateInWords(release)}</SrOnly>
      {/* On a phone it would cover the decision, which doesn't wait for long. */}
      {isNoticeInView && (
        <UpdateBanner
          release={release}
          moment={moment}
          hasSaveFailed={hasSaveFailed}
          takesFocus={takesFocus}
          onLater={handleLater}
          onUpdate={handleUpdate}
        />
      )}
      {tellsOfSpace && !isNoticeInView && <SpaceNotice unsaved={unsaved} />}
      {freeingSpace && <FreeSpaceDialog onClose={() => setFreeSpaceOpen(false)} />}
    </ErrorBoundary>
  );
};

export default RootLayout;
