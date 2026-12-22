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

/** The app's music volume (`useVolumeControls`), so muting here mutes there too. */
const VOLUME_KEY = "alertVolume";

const readVolume = (): number => {
  try {
    const volume: unknown = JSON.parse(localStorage.getItem(VOLUME_KEY) ?? "1");
    return typeof volume === "number" && volume >= 0 && volume <= 1 ? volume : 1;
  } catch {
    return 1;
  }
};

const addMusic = (themeUrl: string): void => {
  let volume = 0;
  let volumeBeforeMute = 1;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "music-button";

  const apply = (next: number): void => {
    const wasPlaying = volume > 0;
    volume = next;
    if (volume > 0) volumeBeforeMute = volume;
    setAlertVolume(volume);
    if (volume === 0) stopHomeScreenMusic();
    else if (!wasPlaying) startHomeScreenMusic(themeUrl);
    button.textContent = volume > 0 ? "🎵" : "🔇";
    button.title = volume > 0 ? "Mute music" : "Unmute music";
    button.setAttribute("aria-label", button.title);
  };

  button.addEventListener("click", () => {
    const next = volume > 0 ? 0 : volumeBeforeMute;
    try {
      localStorage.setItem(VOLUME_KEY, JSON.stringify(next));
    } catch {
      // Storage is blocked: the choice lasts for this page.
    }
    apply(next);
  });
  // Changed in another tab, or in the app before the browser brought this page back.
  window.addEventListener("storage", (event) => {
    if (event.key === VOLUME_KEY) apply(readVolume());
  });
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) apply(readVolume());
  });

  apply(readVolume());
  document.body.append(button);
  document.documentElement.dataset.music = "";
};

const place = findThemePlace();
if (place && window.name !== HELP_FRAME_NAME) addMusic(place.url);
