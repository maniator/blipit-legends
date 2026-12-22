/**
 * The help is a separate site, so opening it, or any of its pages, loads a new page and ends the
 * sound of the old one. Each page leaves the theme's place here for the next to carry on from.
 */
const STORAGE_KEY = "mainTheme";

/** After longer than this away, the theme starts over. */
export const THEME_PLACE_KEPT_MS = 15_000;

type ThemePlace = {
  /** Address of the recording. Only the app's build knows it, because it changes with its content. */
  url: string;
  /** How far into the theme the last page got. */
  seconds: number;
};

export const leaveThemePlace = ({ url, seconds }: ThemePlace): void => {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ url, seconds, at: Date.now() }));
  } catch {
    // Storage is blocked: the next page starts the theme over, or stays silent.
  }
};

/** The place the last page left, or null if the theme hasn't played in this tab. */
export const findThemePlace = (): ThemePlace | null => {
  try {
    const { url, seconds, at } = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "{}");
    if (typeof url !== "string") return null;
    const isRecent = Date.now() - at < THEME_PLACE_KEPT_MS;
    return { url, seconds: isRecent && seconds > 0 ? seconds : 0 };
  } catch {
    return null;
  }
};
