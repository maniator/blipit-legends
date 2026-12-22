/** Shared with the service worker, which answers from these when the network cannot. */
export const CODE_CACHE = "ballgame-broadcast-code";
/** Recorded announcers. Only devices that have heard them keep them, see booth/recorded/. */
export const BOOTH_CACHE = "ballgame-broadcast-booth";
/** How the names of the studio voices' caches begin. The booth manages these itself. */
export const VOICES_PREFIX = "ballgame-booth-voices-";
export const MEDIA_CACHE = "ballgame-broadcast-media";
