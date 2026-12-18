/// <reference lib="webworker" />

import { BROADCAST_ASSET_VERSION } from "@feat/gameplay/broadcast/cache/assetDigests";
import { isVerifiedBroadcastAsset } from "@feat/gameplay/broadcast/cache/integrity";
import {
  isViewerChunk,
  isViewerResponse,
  VIEWER_CHUNK_CACHE,
  VIEWER_MAX_AGE_SECONDS,
} from "@feat/gameplay/broadcast/cache/viewerChunks";
import { WORKER_CACHE } from "@feat/gameplay/broadcast/commentary/pack/protocol";
import { createLogger } from "@shared/utils/logger";
import { clientsClaim } from "workbox-core";
import { ExpirationPlugin } from "workbox-expiration";
import {
  cleanupOutdatedCaches,
  createHandlerBoundToURL,
  precacheAndRoute,
} from "workbox-precaching";
import { NavigationRoute, registerRoute } from "workbox-routing";
import { CacheFirst, NetworkFirst } from "workbox-strategies";

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{ url: string; revision: string | null }>;
};

const log = createLogger("SW");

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
// Precache all build output entries injected by vite-plugin-pwa and wire up
// cache-first routing for those entries.
// ---------------------------------------------------------------------------
precacheAndRoute(self.__WB_MANIFEST);

// Remove outdated Workbox precache entries (e.g., stale revision hashes from
// previous builds). This only cleans up Workbox-managed caches; legacy
// CacheStorage entries from the previous hand-rolled SW are not affected.
cleanupOutdatedCaches();

// The optional speech worker owns its separately verified data cache. Cache
// only the hashed, same-origin module here, after its first requested use.
registerRoute(
  ({ url }) =>
    url.origin === self.location.origin && /^\/assets\/voiceWorker-[\w-]+\.js$/.test(url.pathname),
  new CacheFirst({
    cacheName: WORKER_CACHE,
    plugins: [
      {
        async cacheWillUpdate({ response }) {
          return isViewerResponse(response) ? response : null;
        },
      },
      new ExpirationPlugin({ maxEntries: 2 }),
    ],
  }),
);

// ---------------------------------------------------------------------------
// Optional broadcast assets are cached only when requested. Static models and
// textures use versioned paths; JS has content hashes. Expiration bounds both
// caches independently without impacting saved games or core PWA startup.
// ---------------------------------------------------------------------------
const broadcastAssetCache = `blipit-broadcast-assets-${BROADCAST_ASSET_VERSION}`;
registerRoute(
  ({ url }) => url.origin === self.location.origin && url.pathname.startsWith("/broadcast/"),
  new CacheFirst({
    cacheName: broadcastAssetCache,
    plugins: [
      {
        async cacheWillUpdate({ request, response }) {
          return (await isVerifiedBroadcastAsset(request.url, response)) ? response : null;
        },
      },
      new ExpirationPlugin({
        maxEntries: 40,
        maxAgeSeconds: 30 * 24 * 60 * 60,
        purgeOnQuotaError: true,
      }),
    ],
  }),
);
// Content-hashed optional JS: prefer a fresh online response so a malformed
// code download is not permanently pinned, but retain offline reuse.
registerRoute(
  ({ url }) => url.origin === self.location.origin && isViewerChunk(url.pathname),
  new NetworkFirst({
    cacheName: VIEWER_CHUNK_CACHE,
    networkTimeoutSeconds: 4,
    plugins: [
      {
        async cacheWillUpdate({ response }) {
          return isViewerResponse(response) ? response : null;
        },
      },
      new ExpirationPlugin({
        maxEntries: 8,
        maxAgeSeconds: VIEWER_MAX_AGE_SECONDS,
        purgeOnQuotaError: true,
      }),
    ],
  }),
);
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (key) =>
                key.startsWith("blipit-broadcast-") &&
                key !== broadcastAssetCache &&
                key !== VIEWER_CHUNK_CACHE,
            )
            .map((key) => caches.delete(key)),
        ),
      ),
  );
});

// ---------------------------------------------------------------------------
// SPA navigation fallback — serve the precached index.html for every
// same-origin navigation request so client-side routes work while offline.
// ---------------------------------------------------------------------------
registerRoute(new NavigationRoute(createHandlerBoundToURL("/index.html")));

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
            return new URL(client.url).pathname === "/game";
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
