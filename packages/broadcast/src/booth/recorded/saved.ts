import { BOOTH_CACHE } from "@feat/broadcast/offline/cacheNames";
import { isPage } from "@feat/broadcast/offline/isPage";

import { keepInCache } from "@storage/deviceSpace";

/** The device's own copy of the recordings, which the service worker answers from. */
const open = async (): Promise<Cache | null> =>
  typeof caches === "undefined" ? null : caches.open(BOOTH_CACHE).catch(() => null);

const absolute = (url: string): string => new URL(url, location.href).href;

/** Those of these files that are on the device. */
export const savedClips = async (urls: readonly string[]): Promise<Set<string>> => {
  const keys = (await (await open())?.keys()) ?? [];
  const have = new Set(keys.map((request) => request.url));
  return new Set(urls.filter((url) => have.has(absolute(url))));
};

/** Unknown addresses answer with the app's own page. */
export const isAudio = (response: Response): boolean =>
  response.ok && (response.headers.get("content-type")?.startsWith("audio/") ?? false);

const onMeteredPlan = (): boolean =>
  (navigator as { connection?: { saveData?: boolean } }).connection?.saveData === true;

/**
 * Saves these recordings, one small file at a time so the game never notices, and drops recordings
 * that have since been replaced. The list is saved too: the service worker does not see the first
 * visit. False if it stopped early, to be carried on another time.
 */
export const saveClips = async (
  /** `known` is everything on the list, wanted on this device or not. */
  { urls, list, known }: { urls: readonly string[]; list: string; known: readonly string[] },
  /** Waits for a good moment. False to stop. */
  quiet: () => Promise<boolean>,
): Promise<boolean> => {
  const cache = await open();
  if (!cache || urls.length === 0 || onMeteredPlan()) return false;
  const have = await savedClips(urls);
  for (const url of urls) {
    if (have.has(url)) continue;
    if (!(await quiet())) return false;
    const response = await fetch(url).catch(() => null);
    if (!response) return false;
    // One recording that is not there is no reason to go without the others.
    if (isAudio(response)) await keepInCache(cache, absolute(url), response, "announcers");
  }
  const names = await fetch(list).catch(() => null);
  if (!names?.ok || isPage(names)) return false;
  await keepInCache(cache, absolute(list), names, "announcers");
  const wanted = new Set(known.map(absolute));
  const old = (await cache.keys()).filter(({ url }) => url.endsWith(".mp3") && !wanted.has(url));
  await Promise.all(old.map((request) => cache.delete(request)));
  return true;
};
