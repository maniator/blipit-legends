/// <reference lib="webworker" />

import { BOOTH_CACHE, CODE_CACHE, MEDIA_CACHE } from "@feat/broadcast/offline/cacheNames";
import { neverAPage } from "@feat/broadcast/offline/isPage";
import { WHATS_NEW } from "@feat/help/helpAddress";
import { isGamePath } from "@shared/utils/gamePath";
import { createLogger } from "@shared/utils/logger";
import { NOT_PAGES } from "@shared/utils/notPages";
import { clientsClaim } from "workbox-core";
import {
  cleanupOutdatedCaches,
  createHandlerBoundToURL,
  matchPrecache,
  precacheAndRoute,
} from "workbox-precaching";
import { NavigationRoute, registerRoute } from "workbox-routing";
import { CacheFirst, NetworkFirst } from "workbox-strategies";

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{ url: string; revision: string | null }>;
};

const log = createLogger("SW");

const THEME_CACHE = "ballgame-main-theme";
/** Workbox plugin: saving a file drops every other file in its cache. */
const onlyNewest = {
  cacheDidUpdate: async ({ cacheName, request }: { cacheName: string; request: Request }) => {
    const cache = await caches.open(cacheName);
    const old = (await cache.keys()).filter((kept) => kept.url !== request.url);
    await Promise.all(old.map((kept) => cache.delete(kept)));
  },
};

// ---------------------------------------------------------------------------
// SKIP_WAITING prompt — the client sends this when the user clicks "Reload" in
// the update banner.  The new SW waits until then so it does not disrupt an
// in-progress game session.
// ---------------------------------------------------------------------------
self.addEventListener("message", (event) => {
  const me = event as ExtendableMessageEvent;
  if (me.data?.type === "SKIP_WAITING") {
    log.log("SKIP_WAITING received — activating new SW");
    me.waitUntil(self.skipWaiting());
  }
});

// ---------------------------------------------------------------------------
// "What's new" in the help comes from the server when there is a connection: the
// notice of a new version links to it, and the copy saved here is from the old one.
// ---------------------------------------------------------------------------
registerRoute(
  ({ url, sameOrigin }) => sameOrigin && url.pathname === WHATS_NEW,
  async ({ request }) => {
    const saved = () => matchPrecache(`${WHATS_NEW}index.html`);
    const online = await fetch(request, { signal: AbortSignal.timeout(4000) }).catch(
      () => undefined,
    );
    return (online?.ok ? online : await saved()) ?? Response.error();
  },
);

// ---------------------------------------------------------------------------
// Precache all build output entries injected by vite-plugin-pwa and wire up
// cache-first routing for those entries.
// ---------------------------------------------------------------------------
precacheAndRoute(self.__WB_MANIFEST, {
  // Help addresses may carry a query, such as a share tag or the timestamp its search adds.
  urlManipulation: ({ url }) =>
    url.pathname.startsWith("/help/")
      ? [new URL(url.pathname.replace(/\/$/, "/index.html"), url)]
      : [],
});

// Remove outdated Workbox precache entries (e.g., stale revision hashes from
// previous builds). This only cleans up Workbox-managed caches; legacy
// CacheStorage entries from the previous hand-rolled SW are not affected.
cleanupOutdatedCaches();

// ---------------------------------------------------------------------------
// SPA navigation fallback — serve the precached index.html for every
// same-origin navigation request so client-side routes work while offline.
// ---------------------------------------------------------------------------
registerRoute(new NavigationRoute(createHandlerBoundToURL("/index.html"), { denylist: NOT_PAGES }));

// ---------------------------------------------------------------------------
// 3D Broadcast — too large to install for people who never open it, so whatever
// it loads is kept from then on and it works offline afterwards. Code has a hash
// in its name; models and sounds do not, so those are checked when online.
// offlineCopy.ts saves the rest and clears out old files.
// Voices are left alone: the booth manages its own download.
// ---------------------------------------------------------------------------
// The page saves files with a plain request; imports and images ask with other headers.
const SAVED_BY_PAGE = { ignoreVary: true };
registerRoute(
  ({ url, sameOrigin }) =>
    sameOrigin && /\/assets\/(broadcast\/|[^/]*\.worker-)/.test(url.pathname),
  new CacheFirst({
    cacheName: CODE_CACHE,
    matchOptions: SAVED_BY_PAGE,
    plugins: [neverAPage],
  }),
);
registerRoute(
  ({ url, sameOrigin }) =>
    sameOrigin && /\/broadcast\/(characters|ballpark|audio)\//.test(url.pathname),
  new NetworkFirst({
    cacheName: MEDIA_CACHE,
    matchOptions: SAVED_BY_PAGE,
    networkTimeoutSeconds: 8,
    plugins: [neverAPage],
  }),
);

// Recorded announcers: a changed recording gets a new name, only their list keeps its own.
registerRoute(
  ({ url, sameOrigin }) => sameOrigin && /\/broadcast\/booth\/.+\.mp3$/.test(url.pathname),
  new CacheFirst({
    cacheName: BOOTH_CACHE,
    matchOptions: SAVED_BY_PAGE,
    plugins: [neverAPage],
  }),
);
registerRoute(
  ({ url, sameOrigin }) => sameOrigin && url.pathname.endsWith("/broadcast/booth/manifest.json"),
  new NetworkFirst({
    cacheName: BOOTH_CACHE,
    matchOptions: SAVED_BY_PAGE,
    networkTimeoutSeconds: 4,
    plugins: [neverAPage],
  }),
);

// ---------------------------------------------------------------------------
// Main theme — kept from the first time it loads through here (usually the second visit), so it
// also plays offline. Its name changes with its content, and only the newest one stays. Muted visitors never download it.
// ---------------------------------------------------------------------------
registerRoute(
  ({ url, sameOrigin }) => sameOrigin && /\/assets\/main-theme-[^/]+\.mp3$/.test(url.pathname),
  new CacheFirst({ cacheName: THEME_CACHE, plugins: [neverAPage, onlyNewest] }),
);

// Take immediate control of all open tabs on first install.
clientsClaim();

// ---------------------------------------------------------------------------
// Handle notification action button clicks and notification body clicks.
// Posts a NOTIFICATION_ACTION message back to the game page so it can
// dispatch the correct reducer action without the user needing to open the tab.
// ---------------------------------------------------------------------------
self.addEventListener("notificationclick", (event) => {
  const ne = event as NotificationEvent;
  const action = ne.action || "focus";
  log.log(`notificationclick fired — action="${action}", tag="${ne.notification.tag}"`);
  ne.notification.close();

  ne.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientList) => {
        const windowClients = clientList as WindowClient[];
        log.log(`matchAll found ${windowClients.length} window client(s)`);

        const gameClients = windowClients.filter((client) => {
          try {
            return isGamePath(new URL(client.url).pathname);
          } catch {
            return false;
          }
        });
        const deliveryClients = gameClients.length > 0 ? gameClients : windowClients;
        const client = deliveryClients[0];
        if (!client) {
          log.warn(
            "No window clients found — cannot deliver NOTIFICATION_ACTION; user may need to re-open the tab",
          );
          return;
        }

        const data = ne.notification.data as
          | { decision?: unknown; gameInstanceId?: string; pitchKey?: number }
          | undefined;
        log.log(
          `Posting NOTIFICATION_ACTION action="${action}" to ${deliveryClients.length} client(s)`,
        );
        for (const deliveryClient of deliveryClients) {
          deliveryClient.postMessage({
            type: "NOTIFICATION_ACTION",
            action,
            payload: data?.decision,
            gameInstanceId: data?.gameInstanceId,
            pitchKey: data?.pitchKey,
          });
        }

        return client
          .focus()
          .then(() => log.log("client.focus() resolved — tab brought to foreground"))
          .catch((err) => log.warn("client.focus() failed (may be blocked by browser):", err));
      })
      .catch((err) => log.error("notificationclick handler failed:", err)),
  );
});
