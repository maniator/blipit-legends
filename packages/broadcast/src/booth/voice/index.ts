import { track } from "@feat/broadcast/analytics/events";
import type { BoothLine, VoiceEngine, VoiceEngineKind } from "@feat/broadcast/booth/types";

import { createRecordedVoice } from "../recorded/engine";
import type { GameRecordings } from "../recorded/oneVoice";
import { createDeviceEngine, hasDeviceVoice } from "./deviceEngine";
import { createNeuralEngine, TOO_SLOW } from "./neuralEngine";
import type { VoicePack } from "./pack";
import { createSilentEngine } from "./silentEngine";
import { isSlowDevice, rememberSlowDevice } from "./slowDevice";

export interface VoiceEngineOptions {
  /** Booth channel of the stadium mixer. Null until audio is unlocked. */
  output: () => AudioNode | null;
  /** Studio voices are used only when this pack is downloaded. */
  pack?: VoicePack;
  /** Lines performed ahead of time, for the broadcast styles that have them. */
  recordings?: GameRecordings;
  /** "auto" takes the best voice this device can run. */
  prefer?: "auto" | "device" | "silent";
  /** The booth changed voices by itself, with a sentence the settings panel can show. */
  onKindChange?: (kind: VoiceEngineKind, reason: string) => void;
  /** Runs `takeOver` at a moment when a change of voice does not cut a play in two. */
  betweenPlays?: (takeOver: () => void) => void;
}

const fallback = (): VoiceEngine =>
  hasDeviceVoice() ? createDeviceEngine() : createSilentEngine();

/**
 * The device's own voice starts every broadcast, because it can speak at once. Studio voices are
 * timed behind it and take over, once, only on a device that keeps up; one that cannot stays on
 * its own voice. Either way there is always somebody talking.
 */
export const createVoiceEngine = (options: VoiceEngineOptions): VoiceEngine => {
  const { output, pack, recordings, prefer = "auto" } = options;
  const { onKindChange, betweenPlays = (go) => go() } = options;
  const recorded = recordings && prefer === "auto" ? createRecordedVoice(recordings, output) : null;
  let muted = false;
  let gone = false;
  let studio: VoiceEngine | null = null;
  const backup = prefer === "silent" ? createSilentEngine() : fallback();
  // With no other voice there is nothing to lose by using the studio voices from the start.
  let onStudio = false;
  const current = () => (onStudio && studio ? studio : backup);
  let onRecordings = false;
  /** The list of recordings is on its way, for announcers turned on during a game. */
  let arriving = false;
  /** The recordings are here and will be used, though nobody has said anything yet. */
  let expected = false;
  const kindNow = () => (onRecordings || expected ? "recorded" : current().kind);
  const switchKind = (next: boolean) => {
    const before = onRecordings || expected;
    expected = false;
    onRecordings = next;
    if (next !== before) onKindChange?.(kindNow(), "");
  };
  // A game that is continued may be silent for a long time. The page has to know before then
  // whether its announcers can go on behind another app.
  const expectRecordings = () => {
    if (gone || muted || onRecordings || expected || !recordings?.covers()) return;
    expected = true;
    onKindChange?.("recorded", "");
  };

  const demote = (reason: string, hopeless?: boolean) => {
    if (!studio) return;
    const old = studio;
    studio = null;
    onStudio = false;
    if (hopeless) rememberSlowDevice();
    track("broadcast_voices_failed", { reason: hopeless === undefined ? "broken" : "slow" });
    onKindChange?.(kindNow(), reason);
    old.dispose();
  };

  // Loading the studio voices takes much of a phone's memory, so not before a line needs them.
  let opened = false;
  const openStudio = () => {
    if (opened) return;
    opened = true;
    if (prefer !== "auto" || pack?.getState().status !== "ready") return;
    if (isSlowDevice()) {
      queueMicrotask(() => onKindChange?.(kindNow(), TOO_SLOW));
    } else {
      onStudio = backup.kind === "silent";
      studio = createNeuralEngine({
        pack,
        output,
        onUnusable: demote,
        onProven: () =>
          betweenPlays(() => {
            if (onStudio || !studio) return;
            onStudio = true;
            onKindChange?.(kindNow(), "");
          }),
      });
    }
  };
  if (!recorded) openStudio();

  return {
    get kind() {
      return kindNow();
    },
    async whenReady(signal: AbortSignal) {
      // With the announcers off there is nothing to fetch for.
      if (!muted) await recordings?.ready();
      if (recordings?.covers()) return expectRecordings();
      await current().whenReady(signal);
    },
    prepare(line: BoothLine, signal: AbortSignal) {
      if (recorded?.has(line)) return muted ? Promise.resolve() : recorded.prepare(line);
      openStudio();
      // Before it is in use, this puts the studio voice to the test. Nobody waits for the result.
      const trial = studio?.prepare(line, signal).catch(() => undefined);
      return onStudio && trial ? trial : backup.prepare(line, signal).catch(() => undefined);
    },
    speak(line: BoothLine, signal: AbortSignal) {
      // A muted booth keeps time in the other engines, which know how long a line takes.
      const voice = recorded?.has(line) && !muted ? recorded : null;
      if (!muted && !voice && recordings) {
        // A play the recordings never learned still has to be said. One sentence, then the
        // recorded voice goes on. The kind of voice on the screen does not change for it.
        if (line.unrecorded) {
          openStudio();
          return current()
            .speak(line, signal)
            .catch(() => false);
        }
        // Written before the recordings were known: one quiet line is better than two voices.
        const awaited = arriving && !recordings.settled();
        if (onRecordings || awaited || recordings.due()) return Promise.resolve(false);
        // Where there is no other voice to be heard, the recordings are still welcome later.
        if (current().kind !== "silent") recordings.settleForAnother();
      }
      if (!muted) switchKind(voice !== null);
      return (voice ?? current()).speak(line, signal).catch(() => false);
    },
    setPaused(next) {
      recorded?.setPaused(next);
      backup.setPaused(next);
      studio?.setPaused(next);
    },
    setVolume(next) {
      muted = next === 0;
      if (!muted && recorded && !arriving) {
        arriving = true;
        void recorded.warm().finally(() => {
          arriving = false;
          expectRecordings();
        });
      }
      recorded?.setVolume(next);
      backup.setVolume(next);
      // Studio voices run through the mixer, which already applies the volume.
      studio?.setVolume(Math.sign(next));
    },
    dispose() {
      gone = true;
      recorded?.dispose();
      studio?.dispose();
      studio = null;
      backup.dispose();
    },
  };
};
