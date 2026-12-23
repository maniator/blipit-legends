/** Keeps the orchestra about as loud as the simple version it replaced; its big moments are louder. */
const THEME_LEVEL = 0.6;

/** Same name as when the service worker kept it, so nobody downloads it again. */
const THEME_CACHE = "ballgame-main-theme";

/** Keeps the file for the next visit, also offline, and drops the one it replaces. */
const keepTheme = async (cache: Cache, url: string, response: Response): Promise<void> => {
  await cache.put(url, response);
  const { href } = new URL(url, location.href);
  const old = (await cache.keys()).filter((kept) => kept.url !== href);
  await Promise.all(old.map((kept) => cache.delete(kept)));
};

/**
 * Downloads and unpacks the recorded main theme. Rejects when offline and never heard before.
 * The page keeps the file itself and the service worker stays out of it: in Safari, leaving the
 * page while the theme came through the worker could hold up the next page for over a minute.
 */
export const loadHomeTheme = async (ctx: BaseAudioContext, url: string): Promise<AudioBuffer> => {
  // Browsers can block storage. Then the theme only needs a connection each time.
  const cache =
    typeof caches === "undefined" ? null : await caches.open(THEME_CACHE).catch(() => null);
  try {
    const kept = await cache?.match(url);
    if (kept) return await ctx.decodeAudioData(await kept.arrayBuffer());
  } catch {
    // A kept file that can't be read is replaced by the download below.
  }
  const response = await fetch(url);
  if (!response.ok) throw new Error(`main theme: ${response.status}`);
  // Without its file, the app's address can answer with a page.
  if (cache && !response.headers.get("content-type")?.includes("text/html")) {
    void keepTheme(cache, url, response.clone()).catch(() => {});
  }
  return ctx.decodeAudioData(await response.arrayBuffer());
};

/**
 * Plays the theme from `from` seconds in, over and over, until the context closes.
 * Returns a function that says how many seconds in it is.
 */
export const playHomeTheme = (
  ctx: BaseAudioContext,
  out: AudioNode,
  theme: AudioBuffer,
  from: number,
): (() => number) => {
  const level = ctx.createGain();
  level.gain.value = THEME_LEVEL;
  level.connect(out);
  const source = ctx.createBufferSource();
  source.buffer = theme;
  source.loop = true;
  source.connect(level);
  const startedAt = ctx.currentTime;
  source.start(0, from % theme.duration);
  return () => (from + ctx.currentTime - startedAt) % theme.duration;
};
