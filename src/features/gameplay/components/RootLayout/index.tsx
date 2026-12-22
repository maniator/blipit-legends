import * as React from "react";

import DataUpgradeFailed from "@feat/gameplay/components/DataUpgradeFailed";
import { ErrorBoundary } from "@feat/gameplay/components/Game/ErrorBoundary";
import UpdateBanner from "@shared/components/UpdateBanner";
import { useSeedDemoTeams } from "@shared/hooks/useSeedDemoTeams";
import { useServiceWorkerUpdate } from "@shared/hooks/useServiceWorkerUpdate";
import { isGamePath } from "@shared/utils/gamePath";
import { isUpdateNoticeHeld, subscribeToUpdateNotice } from "@shared/utils/updateNotice";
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
 * (`useHoldUpdateNotice`), and once shown it stays until it is answered.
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
  const noticeHeld = React.useSyncExternalStore(subscribeToUpdateNotice, isUpdateNoticeHeld);
  const [noticeShown, setNoticeShown] = React.useState(false);
  if (noticeShown !== updateAvailable && !(updateAvailable && noticeHeld)) {
    setNoticeShown(updateAvailable);
  }

  return (
    <ErrorBoundary>
      {upgradeError && !isContactRoute ? (
        <DataUpgradeFailed error={upgradeError} onUpdate={reload} />
      ) : (
        <Outlet />
      )}
      {noticeShown && (
        <UpdateBanner inGame={isGamePath(pathname)} onDismiss={dismiss} onReload={reload} />
      )}
    </ErrorBoundary>
  );
};

export default RootLayout;
