import { downloadStep, track } from "@feat/broadcast/analytics/events";
import type { VoicePack } from "@feat/broadcast/booth/voice/pack";
import { createVoicePack } from "@feat/broadcast/booth/voice/pack";
import { VOICE_NAMES, voiceFile } from "@feat/broadcast/booth/voice/voiceNames";

/**
 * The one studio voice download of this app. Pages and the broadcast share it, so a download
 * started before a game carries on into it and can be stopped from anywhere.
 */
let shared: VoicePack | null = null;
let running: AbortController | null = null;
let download: Promise<unknown> = Promise.resolve();

const createReportedPack = (): VoicePack => {
  const pack = createVoicePack(
    `${import.meta.env.BASE_URL}broadcast/voices/`,
    VOICE_NAMES.map(voiceFile),
  );
  let before = pack.getState().status;
  pack.subscribe(({ status }) => {
    // A look at the files that was under way when the download began, not the end of it.
    if (status === "available" && running && !running.signal.aborted) return;
    const step = downloadStep(before, status);
    before = status;
    if (step) track("broadcast_download", { item: "voices", step });
  });
  return pack;
};

export const studioVoicePack = (): VoicePack => (shared ??= createReportedPack());

/** Looks for the voices, unless a download is already telling us about them. */
export const checkStudioVoices = async (): Promise<void> => {
  if (!running) await studioVoicePack().check();
};

export const downloadStudioVoices = async (): Promise<void> => {
  if (running) return;
  const mine = new AbortController();
  running = mine;
  try {
    download = studioVoicePack().download(mine.signal);
    await download;
  } finally {
    if (running === mine) running = null;
  }
};

/** Files that already arrived are kept, so a later download continues from there. */
export const stopStudioVoices = async (): Promise<void> => {
  running?.abort();
  await download.catch(() => undefined);
};
