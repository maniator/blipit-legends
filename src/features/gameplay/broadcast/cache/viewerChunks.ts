/** Vite emits the optional viewer separately from the core Workbox precache. */
export const VIEWER_CHUNK_CACHE = "blipit-broadcast-chunks-v2";
export const VIEWER_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;
export const VIEWER_META = "broadcast-chunks";
const viewer = /^\/assets\/BroadcastCanvas-[\w-]+\.js$/;
const graphics = /^\/assets\/broadcast-[\w-]+\.js$/;

export function isViewerChunk(path: string): boolean {
  return viewer.test(path) || graphics.test(path);
}

export function isViewerManifest(paths: string[]): boolean {
  return (
    paths.every(isViewerChunk) &&
    paths.some((path) => viewer.test(path)) &&
    paths.some((path) => graphics.test(path))
  );
}

export function isViewerResponse(response: Response): boolean {
  return (
    response.status === 200 &&
    /javascript|ecmascript/i.test(response.headers.get("content-type") ?? "")
  );
}

/**
 * A failed dynamic import can poison the current document's module map.
 * Require the exact optional URLs emitted with this shell before attempting an
 * offline import. The shared runtime cache can also contain older releases.
 */
export async function viewerAvailable(): Promise<boolean> {
  if (navigator.onLine !== false) return true;
  try {
    const meta = document.querySelector<HTMLMetaElement>(`meta[name="${VIEWER_META}"]`);
    const paths = meta?.content.split(" ") ?? [];
    if (!navigator.serviceWorker?.controller || !isViewerManifest(paths)) return false;
    if (!("caches" in window) || !(await caches.has(VIEWER_CHUNK_CACHE))) return false;
    const cache = await caches.open(VIEWER_CHUNK_CACHE);
    // Module downloads can carry Vary: Origin. Reuse the stored request so
    // cache.match sees the same headers, and compare exact same-origin URLs.
    const keys = await cache.keys();
    const entries = await Promise.all(
      paths.map((path) => {
        const url = new URL(path, location.origin).href;
        const request = keys.find((key) => key.url === url);
        return request && cache.match(request);
      }),
    );
    const oldest = Date.now() - VIEWER_MAX_AGE_SECONDS * 1000;
    return entries.every((entry) => {
      if (!entry || !isViewerResponse(entry)) return false;
      // Match Workbox ExpirationPlugin's Date-header check.
      const date = Date.parse(entry.headers.get("date") ?? "");
      return Number.isNaN(date) || date >= oldest;
    });
  } catch {
    // Some private browsing policies deny all access to Cache Storage.
    return false;
  }
}
