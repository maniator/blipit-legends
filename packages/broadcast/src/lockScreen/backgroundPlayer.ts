import { appLog } from "@shared/utils/logger";

const SAMPLE_RATE = 8000;
/** Chrome takes anything of five seconds or less for a beep, not for something to listen to. */
const SECONDS = 10;
/** What browsers may ask for before they play anything. A finger's `pointerdown` is too early. */
const GESTURES = ["click", "keydown"] as const;
const HEADER_BYTES = 44;
/** The middle of an unsigned 8-bit sample's range. */
const SILENCE = 128;

/** A silent WAV file: mono, 8 bits, made here so that it needs no download. */
export const silentRecording = (): Blob => {
  const samples = SAMPLE_RATE * SECONDS;
  const bytes = new Uint8Array(HEADER_BYTES + samples).fill(SILENCE, HEADER_BYTES);
  const view = new DataView(bytes.buffer);
  const tag = (at: number, text: string) => bytes.set(new TextEncoder().encode(text), at);
  tag(0, "RIFF");
  view.setUint32(4, bytes.length - 8, true);
  tag(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  tag(36, "data");
  view.setUint32(40, samples, true);
  return new Blob([bytes], { type: "audio/wav" });
};

export interface BackgroundPlayer {
  setPlaying: (playing: boolean) => void;
  dispose: () => void;
}

/**
 * Tells the phone that this page is playing something, as a music app would. All sound here is
 * Web Audio, which Chrome on Android does not count as media: it puts nothing on the lock screen
 * and does not stay awake for it, so the phone silences the game as soon as nobody looks at it.
 * A silent recording on repeat does count. It must not be muted, or Chrome stops it.
 *
 * The phone also stops the recording for a call and starts it again afterwards, which is the
 * only sign of a call a page gets. `onTakenOver` reports both.
 */
export const createBackgroundPlayer = (
  onTakenOver: (playing: boolean) => void,
): BackgroundPlayer => {
  const source = URL.createObjectURL(silentRecording());
  const audio = new Audio(source);
  audio.loop = true;
  let wanted = false;

  const report = () => {
    const playing = !audio.paused;
    if (playing !== wanted) onTakenOver(playing);
  };
  audio.addEventListener("pause", report);
  audio.addEventListener("play", report);

  const stopWaiting = () =>
    GESTURES.forEach((gesture) => window.removeEventListener(gesture, start));
  const start = () => {
    stopWaiting();
    audio.play().catch((error: unknown) => {
      if (!wanted || !audio.paused) return;
      appLog.warn("[broadcast] not allowed to play on in the background yet:", error);
      // Some browsers want a tap first, and one for each recording.
      GESTURES.forEach((gesture) => window.addEventListener(gesture, start));
    });
  };

  return {
    setPlaying: (playing) => {
      wanted = playing;
      if (playing) {
        if (audio.paused) start();
        return;
      }
      stopWaiting();
      audio.pause();
    },
    dispose: () => {
      wanted = false;
      stopWaiting();
      audio.removeEventListener("pause", report);
      audio.removeEventListener("play", report);
      audio.pause();
      // Without this the browser keeps the game on the lock screen.
      audio.removeAttribute("src");
      audio.load();
      URL.revokeObjectURL(source);
    },
  };
};
