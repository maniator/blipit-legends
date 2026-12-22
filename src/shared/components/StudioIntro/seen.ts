/**
 * localStorage key that says the studio's intro has been shown on this device. Browser tests set
 * it beforehand (playwright.config.ts), so that the intro doesn't cover what they look at.
 */
export const STUDIO_INTRO_SEEN_KEY = "ballgame:studioIntroSeen";

const STORAGE_CHECK_KEY = `${STUDIO_INTRO_SEEN_KEY}:check`;

/** Remembers that the intro was shown. False if that can't be stored. */
export const markIntroSeen = (): boolean => {
  try {
    localStorage.setItem(STUDIO_INTRO_SEEN_KEY, "1");
    return true;
  } catch {
    return false;
  }
};

/**
 * The intro plays once on a device, and only when the app is opened on its home screen: a link to
 * a page or a reloaded game goes straight there. Where nothing can be stored it would come back
 * every time, so it never plays there.
 */
export const isIntroDue = (): boolean => {
  if (window.location.pathname !== "/") return false;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  try {
    if (localStorage.getItem(STUDIO_INTRO_SEEN_KEY) !== null) return false;
    // Reading can work where writing doesn't, for example when the storage is full.
    localStorage.setItem(STORAGE_CHECK_KEY, "1");
    localStorage.removeItem(STORAGE_CHECK_KEY);
    return true;
  } catch {
    return false;
  }
};
