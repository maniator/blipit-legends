import * as React from "react";

import { type Release, releaseOnline } from "@shared/utils/release";
import { useRegisterSW } from "virtual:pwa-register/react";

export interface ServiceWorkerUpdateHook {
  /** A new version is ready and not in use yet. Closing the notice doesn't change that. */
  isWaiting: boolean;
  /** What is known about the new version, once it is waiting. */
  release: Release | null;
  /** Whether to tell the player about it: once per version, or when they ask. */
  isNoticeOpen: boolean;
  closeNotice: () => void;
  openNotice: () => void;
  updateNow: () => void;
}

const UPDATE_INTERVAL_MS = 60 * 60 * 1000; // 60 minutes

/** Remembers the commit of the version whose notice was closed. */
export const CLOSED_KEY = "ballgame:updateNoticeClosed";

/** Browsers can block storage. Then the notice only comes back after a reload. */
const withStorage = <T>(action: (storage: Storage) => T): T | undefined => {
  try {
    return action(localStorage);
  } catch {
    return undefined;
  }
};

/** `/?_sw_update=1` acts as if a version was waiting, for tests without a second build. */
const isForced = () => new URLSearchParams(window.location.search).has("_sw_update");

/**
 * Registers the service worker via vite-plugin-pwa's `useRegisterSW` and follows new versions of
 * the app until they are in use.
 *
 * A new service worker installs and then waits, so that it never swaps the app under a game. It
 * takes over with `updateNow()`, or when every window of the app has been closed.
 *
 * The plugin tells of the first waiting version only, and a long session can see several. So this
 * watches the registration itself.
 *
 * Update checks are also triggered on tab focus and every 60 minutes so the app detects new
 * versions even when installed as a PWA (where the browser's built-in navigation-based update
 * check never fires).
 */
export function useServiceWorkerUpdate(): ServiceWorkerUpdateHook {
  const registrationRef = React.useRef<ServiceWorkerRegistration | undefined>(undefined);
  const lastWaitingRef = React.useRef<ServiceWorker | null>(null);
  const [update, setUpdate] = React.useState<{ release: Release | null } | null>(null);
  const [isNoticeOpen, setIsNoticeOpen] = React.useState(false);

  // The news is fetched first, so that the notice opens, and is read out, complete.
  const tell = React.useCallback(async () => {
    const release = await releaseOnline();
    const closed = withStorage((storage) => storage.getItem(CLOSED_KEY));
    setUpdate({ release });
    // Without the news nobody can tell which version waits. A player who has put one off before
    // gets the button only, not a notice at every start without a connection.
    setIsNoticeOpen(release ? release.sha !== closed : !closed);
  }, []);

  const { updateServiceWorker } = useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      registrationRef.current = registration;
      if (!registration) return;
      const look = () => {
        const { waiting, active } = registration;
        // Without an active one this is the first visit, and nothing is being replaced.
        if (!waiting || !active || waiting === lastWaitingRef.current) return;
        lastWaitingRef.current = waiting;
        void tell();
      };
      const follow = () => registration.installing?.addEventListener("statechange", look);
      look();
      follow();
      registration.addEventListener("updatefound", follow);
    },
  });

  React.useEffect(() => {
    if (isForced()) void tell();
  }, [tell]);

  React.useEffect(() => {
    const checkForUpdate = () => registrationRef.current?.update().catch(() => {});

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") checkForUpdate();
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    const intervalId = setInterval(checkForUpdate, UPDATE_INTERVAL_MS);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      clearInterval(intervalId);
    };
  }, []);

  const closeNotice = React.useCallback(() => {
    setIsNoticeOpen(false);
    const sha = update?.release?.sha;
    if (sha) withStorage((storage) => storage.setItem(CLOSED_KEY, sha));
  }, [update]);
  const openNotice = React.useCallback(() => setIsNoticeOpen(true), []);

  const updateNow = React.useCallback(() => {
    const reload = () => window.location.reload();
    // Another window may have put the new version in use already.
    if (!registrationRef.current?.waiting) return reload();
    // The plugin reloads by itself, but not in the session that installed the app.
    navigator.serviceWorker.addEventListener("controllerchange", reload, { once: true });
    void updateServiceWorker(true);
  }, [updateServiceWorker]);

  return {
    isWaiting: update !== null,
    release: update?.release ?? null,
    isNoticeOpen,
    closeNotice,
    openNotice,
    updateNow,
  };
}
