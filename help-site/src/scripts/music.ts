/**
 * The app's main theme, carrying on from where the player left the app or the last help page.
 * Silent for someone who came straight to the help, and inside the game's help window.
 */
import {
  setAlertVolume,
  startHomeScreenMusic,
  stopHomeScreenMusic,
} from "@feat/gameplay/utils/announce";
import { findThemePlace } from "@feat/gameplay/utils/themePlace";
import { HELP_FRAME_NAME } from "@feat/help/helpAddress";
import { ICON_SHAPES, type IconName } from "@shared/components/Icon/shapes";

/** The app's music volume (`useVolumeControls`), so muting here mutes there too. */
const VOLUME_KEY = "alertVolume";

const readVolume = (key: string, storage: () => Storage): number => {
  try {
    const volume: unknown = JSON.parse(storage().getItem(key) ?? "1");
    return typeof volume === "number" && volume >= 0 && volume <= 1 ? volume : 1;
  } catch {
    return 1;
  }
};

/** Every help link loads a new page, so the level to go back to is kept outside it. */
const BEFORE_MUTE_KEY = "musicVolumeBeforeMute";

/** The same drawing as Icon.astro, which a script cannot use. */
const iconMarkup = (name: IconName): string => {
  const { main, accent } = ICON_SHAPES[name];
  const accentPath = accent ? `<path class="icon-accent" d="${accent}"></path>` : "";
  return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${main}"></path>${accentPath}</svg>`;
};

const addMusic = (themeUrl: string): void => {
  let volume = 0;
  let volumeBeforeMute = readVolume(BEFORE_MUTE_KEY, () => sessionStorage) || 1;
  /** Browsers can hold sound back until a tap. The button then offers to play, not to mute. */
  let isHeard = false;
  let wasSilentWhenPressed = false;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "music-button";

  const label = (): void => {
    button.innerHTML = iconMarkup(isHeard ? "music" : "mute");
    button.title = isHeard ? "Mute music" : volume > 0 ? "Play music" : "Unmute music";
    button.setAttribute("aria-label", button.title);
  };

  const apply = (next: number): void => {
    const wasPlaying = volume > 0;
    volume = next;
    if (volume > 0) volumeBeforeMute = volume;
    setAlertVolume(volume);
    if (volume === 0) {
      isHeard = false;
      stopHomeScreenMusic();
    } else if (!wasPlaying) {
      startHomeScreenMusic(themeUrl, () => {
        isHeard = true;
        label();
      });
    }
    label();
  };

  // The press itself lets the sound start, sometimes before the click arrives.
  const notePress = (): void => {
    wasSilentWhenPressed = !isHeard;
  };
  button.addEventListener("pointerdown", notePress);
  button.addEventListener("keydown", notePress);
  button.addEventListener("click", () => {
    const wasSilent = wasSilentWhenPressed || !isHeard;
    wasSilentWhenPressed = false;
    if (volume > 0 && wasSilent) return;
    const next = volume > 0 ? 0 : volumeBeforeMute;
    try {
      if (next === 0) sessionStorage.setItem(BEFORE_MUTE_KEY, JSON.stringify(volume));
      localStorage.setItem(VOLUME_KEY, JSON.stringify(next));
    } catch {
      // Storage is blocked: the choice lasts for this page.
    }
    apply(next);
  });
  // Changed in another tab, or in the app before the browser brought this page back.
  window.addEventListener("storage", (event) => {
    if (event.key === VOLUME_KEY) apply(readVolume(VOLUME_KEY, () => localStorage));
  });
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) apply(readVolume(VOLUME_KEY, () => localStorage));
  });

  apply(readVolume(VOLUME_KEY, () => localStorage));
  document.body.append(button);
  document.documentElement.dataset.music = "";
};

const place = findThemePlace();
if (place && window.name !== HELP_FRAME_NAME) addMusic(place.url);
