import {
  BROADCAST_SETTINGS_KEY,
  sanitizeBroadcastSettings,
} from "@feat/broadcast/components/settings";

import { stopStudioVoices, studioVoicePack } from "./studioVoices";

/** "Not now" to the studio voices, from outside the settings, and removes them. */
export const declineStudioVoices = async (): Promise<void> => {
  await stopStudioVoices();
  const stored: unknown = JSON.parse(localStorage.getItem(BROADCAST_SETTINGS_KEY) ?? "null");
  const settings = { ...sanitizeBroadcastSettings(stored), studioVoices: "no" };
  localStorage.setItem(BROADCAST_SETTINGS_KEY, JSON.stringify(settings));
  // How useLocalStorage hears of a change that it didn't make.
  window.dispatchEvent(new StorageEvent("local-storage", { key: BROADCAST_SETTINGS_KEY }));
  await studioVoicePack().remove();
};
