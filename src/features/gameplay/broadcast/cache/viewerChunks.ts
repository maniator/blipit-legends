/** Shared with the worker. Vite emits both files outside the core precache. */
export const VIEWER_CHUNK_CACHE = "blipit-broadcast-chunks-v2";
const viewer = /^\/assets\/BroadcastCanvas-.*\.js$/;
const graphics = /^\/assets\/broadcast-.*\.js$/;

export function isViewerChunk(path: string): boolean {
  return viewer.test(path) || graphics.test(path);
}

/**
 * A rejected module can stay rejected until navigation. Avoid importing a
 * known-cold viewer offline. The import itself still checks the current build
 * hashes, so an older cached version can never supply code for the new build.
 */
export async function viewerAvailable(): Promise<boolean> {
  if (navigator.onLine !== false) return true;
  try {
    if (!("caches" in window) || !(await caches.has(VIEWER_CHUNK_CACHE))) return false;
    const cache = await caches.open(VIEWER_CHUNK_CACHE);
    const paths = (await cache.keys()).map((entry) => new URL(entry.url).pathname);
    return paths.some((path) => viewer.test(path)) && paths.some((path) => graphics.test(path));
  } catch {
    // Some private browsing policies deny all access to Cache Storage.
    return false;
  }
}
