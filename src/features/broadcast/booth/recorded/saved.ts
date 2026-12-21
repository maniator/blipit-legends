import { BOOTH_CACHE } from "@feat/broadcast/offline/cacheNames";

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

const onMeteredPlan = (): boolean =>
  (navigator as { connection?: { saveData?: boolean } }).connection?.saveData === true;

/**
 * Saves the whole set, one small file at a time so the game never notices, and drops recordings
 * that have since been replaced. Stops quietly at the first failure; the next game carries on.
 */
export const saveClips = async (
  urls: readonly string[],
  quiet: () => Promise<void>,
): Promise<void> => {
  const cache = await open();
  if (!cache || urls.length === 0 || onMeteredPlan()) return;
  const have = await savedClips(urls);
  for (const url of urls) {
    if (have.has(url)) continue;
    await quiet();
    const response = await fetch(url).catch(() => null);
    const audio = response?.headers.get("content-type")?.startsWith("audio/");
    if (!response?.ok || !audio) return;
    await cache.put(absolute(url), response);
  }
  const wanted = new Set(urls.map(absolute));
  const old = (await cache.keys()).filter(({ url }) => url.endsWith(".mp3") && !wanted.has(url));
  await Promise.all(old.map((request) => cache.delete(request)));
};
