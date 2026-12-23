import * as React from "react";

import DataUpgradeFailed from "@feat/gameplay/components/DataUpgradeFailed";
import { ErrorBoundary } from "@feat/gameplay/components/Game/ErrorBoundary";
import FreeSpaceDialog from "@feat/space/components/FreeSpaceDialog";
import SpaceNotice from "@feat/space/components/SpaceNotice";
import { isFreeSpaceOpen, setFreeSpaceOpen, subscribeToFreeSpace } from "@feat/space/freeSpace";
import { useUnsaved } from "@feat/space/useUnsaved";
import UpdateBanner from "@shared/components/UpdateBanner";
import { useSeedDemoTeams } from "@shared/hooks/useSeedDemoTeams";
import { useServiceWorkerUpdate } from "@shared/hooks/useServiceWorkerUpdate";
import { getGameMoment, subscribeToGameMoment } from "@shared/utils/gameMoment";
import { isGamePath } from "@shared/utils/gamePath";
import { Outlet, useLocation } from "react-router";

import { getDbUpgradeError, subscribeToDbUpgradeError } from "@storage/db";

/**
 * Thin root layout that wraps all routes with the application's ErrorBoundary
 * and renders the matched child route via <Outlet />.
 *
 * Also mounts the SW update banner: when a new SW version is waiting,
 * `useServiceWorkerUpdate` (backed by vite-plugin-pwa's `useRegisterSW`) sets
 * `updateAvailable`, and the banner prompts the user to reload.  The reload
 * sends SKIP_WAITING to the SW before refreshing so the updated assets are
 * guaranteed to be served.  During a game the banner waits for a break
 * (`useTellGameMoment`), and once shown it only steps aside for a manager decision.
 *
 * When the device is full, `SpaceNotice` says what could not be saved (`@storage/deviceSpace`).
 *
 * When the stored data can't be upgraded, `DataUpgradeFailed` replaces every route but the
 * contact page. (Help and Credits don't open the database, so the failure isn't known there.)
 */
const RootLayout: React.FunctionComponent = () => {
  const { updateAvailable, dismiss, reload } = useServiceWorkerUpdate();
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
  if (noticeShown !== updateAvailable && !(updateAvailable && noticeHeld)) {
    setNoticeShown(updateAvailable);
  }

  const unsaved = useUnsaved();
  // The game screen says it itself, clear of its controls. Some game pages need the database first.
  const tellsOfSpace =
    unsaved.length > 0 && (!isGamePath(pathname) || (unsaved.includes("open") && moment === null));
  const freeingSpace = React.useSyncExternalStore(subscribeToFreeSpace, isFreeSpaceOpen);

  return (
    <ErrorBoundary>
      {upgradeError && !isContactRoute ? (
        <DataUpgradeFailed error={upgradeError} onUpdate={reload} />
      ) : (
        <Outlet />
      )}
      {/* On a phone it would cover the decision, which doesn't wait for long. */}
      {noticeShown && moment !== "decision" && !tellsOfSpace && (
        <UpdateBanner moment={moment} onDismiss={dismiss} onReload={reload} />
      )}
      {tellsOfSpace && <SpaceNotice unsaved={unsaved} />}
      {freeingSpace && <FreeSpaceDialog onClose={() => setFreeSpaceOpen(false)} />}
    </ErrorBoundary>
  );
};

export default RootLayout;
