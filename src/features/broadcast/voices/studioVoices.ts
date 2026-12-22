import type { VoicePack } from "@feat/broadcast/booth/voice/pack";
import { createVoicePack } from "@feat/broadcast/booth/voice/pack";

/**
 * The one studio voice download of this app. Pages and the broadcast share it, so a download
 * started before a game carries on into it and can be stopped from anywhere.
 */
let shared: VoicePack | null = null;
let running: AbortController | null = null;

export const studioVoicePack = (): VoicePack =>
  (shared ??= createVoicePack(`${import.meta.env.BASE_URL}broadcast/voices/`));

/** Looks for the voices, unless a download is already telling us about them. */
export const checkStudioVoices = async (): Promise<void> => {
  if (!running) await studioVoicePack().check();
};

export const downloadStudioVoices = async (): Promise<void> => {
  if (running) return;
  const mine = new AbortController();
  running = mine;
  try {
    await studioVoicePack().download(mine.signal);
  } finally {
    if (running === mine) running = null;
  }
};

/** Files that already arrived are kept, so a later download continues from there. */
export const stopStudioVoices = (): void => running?.abort();
